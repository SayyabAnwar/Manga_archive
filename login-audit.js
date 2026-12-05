'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MAX_LOGS = 2000;
const LOCK_AFTER_FAILS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const SESSION_LIFETIME_MS = 8 * 60 * 60 * 1000; // 8 hours
const IDLE_THRESHOLD_MS = 15 * 60 * 1000; // 15 minutes without activity -> Idle
const THIS_HOST = `${os.hostname() || 'server'}:${process.pid}`;

// Modules / tabs for User Rights management (aligned with Manga Archive navigation)
const RIGHTS_MODULES = [
  { key: 'home', label: 'Executive Dashboard', desc: 'KPIs, 12-month trend, department share, latest records', levels: ['none', 'view'] },
  { key: 'dashboard', label: 'Department Wise Record', desc: 'Department-wise pages, pending files, and archive breakdown', levels: ['none', 'view'] },
  { key: 'records', label: 'Archive Records', desc: 'Browse records, add/edit metadata, import CSV (Full = delete)', levels: ['none', 'view', 'edit', 'full'] },
  { key: 'files', label: 'File Tracking', desc: 'Track file Time In / Time Out movements (Full = delete)', levels: ['none', 'view', 'edit', 'full'] },
  { key: 'reports', label: 'Reports', desc: 'Export archive summaries and printable reports', levels: ['none', 'view'] },
  { key: 'users', label: 'User Management', desc: 'Create, edit, delete users and assign rights', levels: ['none', 'view', 'edit', 'full'] },
  { key: 'login-logs', label: 'User Login Log', desc: 'Admin-only audit log of all sign-ins, failed attempts & lockouts', levels: ['none', 'view'], adminOnly: true },
  { key: 'directory', label: 'Departments & Locations', desc: 'Directory overview of departments, sections and locations', levels: ['none', 'view'] },
  { key: 'integrations', label: 'Data & Directory Status', desc: 'Oracle database link status, materialized view cron & LDAP info', levels: ['none', 'view'] },
  { key: 'ai', label: 'AI Assistant', desc: 'Archive AI chat panel & interactive guided tour (View = may use)', levels: ['none', 'view'] }
];

function roleDefaults(role) {
  const isAdmin = String(role || 'User').toUpperCase() === 'ADMIN';
  const out = {};
  for (const mod of RIGHTS_MODULES) {
    if (isAdmin) {
      out[mod.key] = mod.levels[mod.levels.length - 1];
    } else if (mod.adminOnly) {
      out[mod.key] = 'none';
    } else if (mod.key === 'users') {
      out[mod.key] = 'none';
    } else if (mod.key === 'records' || mod.key === 'files') {
      out[mod.key] = 'edit';
    } else {
      out[mod.key] = 'view';
    }
  }
  return out;
}

function parseUserAgent(uaRaw) {
  const ua = String(uaRaw || '');
  let browser = 'API client';
  let osName = 'Other';
  if (ua) {
    let m;
    if ((m = ua.match(/Edg\/(\d+)/))) browser = `Edge ${m[1]}`;
    else if ((m = ua.match(/OPR\/(\d+)/))) browser = `Opera ${m[1]}`;
    else if ((m = ua.match(/Chrome\/(\d+)/))) browser = `Chrome ${m[1]}`;
    else if ((m = ua.match(/Firefox\/(\d+)/))) browser = `Firefox ${m[1]}`;
    else if ((m = ua.match(/Version\/(\d+).*Safari/))) browser = `Safari ${m[1]}`;
    else if (/curl|node|powershell|python|axios|fetch/i.test(ua)) browser = 'API client';
    else browser = 'Browser';

    if (/Windows NT 10\.0|Windows NT 11/i.test(ua)) osName = 'Windows 10/11';
    else if (/Windows/i.test(ua)) osName = 'Windows';
    else if (/Android/i.test(ua)) osName = 'Android';
    else if (/iPhone|iPad|iOS/i.test(ua)) osName = 'iOS';
    else if (/Mac OS X|Macintosh/i.test(ua)) osName = 'macOS';
    else if (/Linux/i.test(ua)) osName = 'Linux';
  }
  return { browser, os: osName };
}

function extractIp(req) {
  const xff = req?.headers?.['x-forwarded-for'];
  const raw = String(xff ? xff.split(',')[0] : (req?.socket?.remoteAddress || req?.connection?.remoteAddress || '127.0.0.1')).trim();
  if (raw === '::1') return '127.0.0.1';
  return raw.replace(/^::ffff:/, '');
}

function pktDateStr(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const pkt = new Date(d.getTime() + 5 * 60 * 60 * 1000);
  return pkt.toISOString().slice(0, 10);
}

function pktTimeHHMM(ms) {
  const pkt = new Date(ms + 5 * 60 * 60 * 1000);
  return pkt.toISOString().slice(11, 16) + ' PKT';
}

function rowToEntry(r) {
  return {
    id: r.LOG_ID,
    sid: r.SESSION_ID || null,
    username: r.USERNAME || 'unknown',
    displayName: r.DISPLAY_NAME || r.USERNAME || 'Unknown',
    role: r.USER_ROLE || 'User',
    department: r.DEPARTMENT || '',
    method: r.AUTH_METHOD || 'Local password',
    status: r.STATUS || 'active',
    failureReason: r.FAILURE_REASON || null,
    signInAt: r.SIGN_IN_AT,
    lastActivityAt: r.LAST_ACTIVITY_AT || null,
    signedOutAt: r.SIGNED_OUT_AT || null,
    ip: r.IP_ADDRESS || '127.0.0.1',
    browser: r.BROWSER || 'Browser',
    os: r.OS_NAME || 'Other',
    hostMachine: r.HOST_MACHINE || ''
  };
}

function createLoginAudit({ dataDir, sessions, oracle = null }) {
  const logFile = path.join(dataDir, 'login-logs.json');
  const rightsFile = path.join(dataDir, 'user-rights.json');

  let logs = (() => {
    try { return JSON.parse(fs.readFileSync(logFile, 'utf8')) || []; }
    catch { return []; }
  })();
  let userRights = (() => {
    try { return JSON.parse(fs.readFileSync(rightsFile, 'utf8')) || {}; }
    catch { return {}; }
  })();

  const lockouts = new Map(); // lower(username) -> { fails: number, lockedUntil: number }
  const lastTouchMs = new Map(); // sid -> timestamp ms (throttle DB updates to once per 15s)
  const revokedCache = new Map(); // sid -> { checkedAt: number, revoked: boolean }
  let saveTimer = null;
  let oracleSchemaReady = false;
  let oracleSchemaPromise = null;
  let rightsSyncedAt = 0;

  const useOracle = () => Boolean(oracle && typeof oracle.enabled === 'function' && oracle.enabled());

  async function ensureOracleSchema() {
    if (!useOracle()) return false;
    if (oracleSchemaReady) return true;
    if (oracleSchemaPromise) return oracleSchemaPromise;
    oracleSchemaPromise = (async () => {
      const ddlList = [
        `CREATE TABLE MANGA_USER_LOGIN_LOGS (
          LOG_ID VARCHAR2(64) PRIMARY KEY,
          SESSION_ID VARCHAR2(128),
          USERNAME VARCHAR2(150) NOT NULL,
          DISPLAY_NAME VARCHAR2(200),
          USER_ROLE VARCHAR2(50),
          DEPARTMENT VARCHAR2(200),
          AUTH_METHOD VARCHAR2(60),
          STATUS VARCHAR2(30) NOT NULL,
          FAILURE_REASON VARCHAR2(400),
          SIGN_IN_AT VARCHAR2(40) NOT NULL,
          LAST_ACTIVITY_AT VARCHAR2(40),
          SIGNED_OUT_AT VARCHAR2(40),
          IP_ADDRESS VARCHAR2(80),
          BROWSER VARCHAR2(100),
          OS_NAME VARCHAR2(100),
          HOST_MACHINE VARCHAR2(120),
          SIGN_IN_MS NUMBER NOT NULL
        )`,
        `CREATE INDEX IDX_MANGA_LOGIN_LOGS_MS ON MANGA_USER_LOGIN_LOGS (SIGN_IN_MS DESC)`,
        `CREATE INDEX IDX_MANGA_LOGIN_LOGS_SID ON MANGA_USER_LOGIN_LOGS (SESSION_ID)`,
        `CREATE TABLE MANGA_USER_LOCKOUTS (
          USERNAME VARCHAR2(150) PRIMARY KEY,
          FAIL_COUNT NUMBER DEFAULT 0,
          LOCKED_UNTIL_MS NUMBER DEFAULT 0,
          UPDATED_AT VARCHAR2(40)
        )`,
        `CREATE TABLE MANGA_USER_RIGHTS (
          USERNAME VARCHAR2(150) PRIMARY KEY,
          RIGHTS_JSON CLOB NOT NULL,
          UPDATED_BY VARCHAR2(150),
          UPDATED_AT VARCHAR2(40)
        )`
      ];
      for (const ddl of ddlList) {
        try {
          await oracle.execute(ddl);
        } catch (err) {
          const msg = String(err?.message || '');
          // ORA-00955: name is already used by an existing object; ORA-01408: column list already indexed
          if (!/ORA-00955|ORA-01408/i.test(msg)) {
            console.warn('[login-audit] Oracle DDL warning:', msg);
            oracleSchemaPromise = null;
            return false;
          }
        }
      }
      oracleSchemaReady = true;
      await syncRightsFromOracle(true);
      return true;
    })();
    return oracleSchemaPromise;
  }

  async function syncRightsFromOracle(force = false) {
    if (!useOracle()) return;
    if (!force && Date.now() - rightsSyncedAt < 15000) return;
    try {
      const ok = oracleSchemaReady || await ensureOracleSchema();
      if (!ok) return;
      const rows = await oracle.query(`SELECT USERNAME, DBMS_LOB.SUBSTR(RIGHTS_JSON, 4000, 1) AS RIGHTS_JSON FROM MANGA_USER_RIGHTS`, {}, 2000);
      const next = {};
      for (const r of rows) {
        const key = String(r.USERNAME || '').trim().toLowerCase();
        if (!key) continue;
        try {
          const parsed = JSON.parse(r.RIGHTS_JSON || '{}');
          if (parsed && typeof parsed === 'object' && Object.keys(parsed).length) next[key] = parsed;
        } catch {}
      }
      userRights = next;
      rightsSyncedAt = Date.now();
    } catch (e) {
      console.warn('[login-audit] could not sync user rights from Oracle:', e.message);
    }
  }

  function saveLogsSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        fs.mkdirSync(dataDir, { recursive: true });
        if (logs.length > MAX_LOGS) logs = logs.slice(0, MAX_LOGS);
        const tmp = logFile + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(logs));
        fs.renameSync(tmp, logFile);
      } catch (e) { console.warn('[login-audit] could not save logs:', e.message); }
    }, 300);
    if (saveTimer.unref) saveTimer.unref();
  }

  function saveRightsLocal() {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const tmp = rightsFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(userRights, null, 2));
      fs.renameSync(tmp, rightsFile);
    } catch (e) { console.warn('[login-audit] could not save rights:', e.message); }
  }

  async function checkLock(username) {
    const key = String(username || '').trim().toLowerCase();
    if (!key) return null;
    if (useOracle()) {
      try {
        if (await ensureOracleSchema()) {
          const rows = await oracle.query(
            `SELECT FAIL_COUNT, LOCKED_UNTIL_MS FROM MANGA_USER_LOCKOUTS WHERE USERNAME = :u`,
            { u: key }, 1
          );
          const row = rows[0];
          if (!row) { lockouts.delete(key); return null; }
          const lockedUntil = Number(row.LOCKED_UNTIL_MS) || 0;
          const fails = Number(row.FAIL_COUNT) || 0;
          if (lockedUntil > Date.now()) {
            return { locked: true, lockedUntil, unlocksAt: pktTimeHHMM(lockedUntil), fails };
          }
          if (lockedUntil && lockedUntil <= Date.now()) {
            await oracle.execute(`DELETE FROM MANGA_USER_LOCKOUTS WHERE USERNAME = :u`, { u: key }).catch(() => {});
            lockouts.delete(key);
          }
          return null;
        }
      } catch (e) {
        console.warn('[login-audit] Oracle checkLock fallback:', e.message);
      }
    }
    const rec = lockouts.get(key);
    if (!rec) return null;
    if (rec.lockedUntil && rec.lockedUntil > Date.now()) {
      return { locked: true, lockedUntil: rec.lockedUntil, unlocksAt: pktTimeHHMM(rec.lockedUntil), fails: rec.fails };
    }
    if (rec.lockedUntil && rec.lockedUntil <= Date.now()) {
      lockouts.delete(key);
    }
    return null;
  }

  async function unlockUser(username) {
    const key = String(username || '').trim().toLowerCase();
    lockouts.delete(key);
    if (useOracle()) {
      try {
        if (await ensureOracleSchema()) {
          await oracle.execute(`DELETE FROM MANGA_USER_LOCKOUTS WHERE USERNAME = :u`, { u: key });
        }
      } catch (e) {
        console.warn('[login-audit] Oracle unlockUser failed:', e.message);
      }
    }
  }

  async function insertLogOracle(entry, nowMs) {
    if (!useOracle()) return;
    try {
      if (await ensureOracleSchema()) {
        await oracle.execute(
          `INSERT INTO MANGA_USER_LOGIN_LOGS
            (LOG_ID, SESSION_ID, USERNAME, DISPLAY_NAME, USER_ROLE, DEPARTMENT, AUTH_METHOD, STATUS, FAILURE_REASON, SIGN_IN_AT, LAST_ACTIVITY_AT, SIGNED_OUT_AT, IP_ADDRESS, BROWSER, OS_NAME, HOST_MACHINE, SIGN_IN_MS)
           VALUES
            (:id, :sid, :username, :displayName, :role, :department, :method, :status, :failureReason, :signInAt, :lastActivityAt, :signedOutAt, :ip, :browser, :os, :hostMachine, :signInMs)`,
          {
            id: entry.id,
            sid: entry.sid,
            username: entry.username.slice(0, 150),
            displayName: String(entry.displayName || '').slice(0, 200),
            role: String(entry.role || 'User').slice(0, 50),
            department: String(entry.department || '').slice(0, 200),
            method: String(entry.method || 'Local password').slice(0, 60),
            status: entry.status,
            failureReason: entry.failureReason ? String(entry.failureReason).slice(0, 400) : null,
            signInAt: entry.signInAt,
            lastActivityAt: entry.lastActivityAt,
            signedOutAt: entry.signedOutAt,
            ip: String(entry.ip || '127.0.0.1').slice(0, 80),
            browser: String(entry.browser || 'Browser').slice(0, 100),
            os: String(entry.os || 'Other').slice(0, 100),
            hostMachine: THIS_HOST.slice(0, 120),
            signInMs: nowMs
          }
        );
      }
    } catch (e) {
      console.warn('[login-audit] Oracle insertLog failed:', e.message);
    }
  }

  async function recordFailure(username, req, method, reason, knownUser = null, isBlocked = false) {
    const key = String(username || '').trim().toLowerCase();
    const now = Date.now();
    let rec = lockouts.get(key) || { fails: 0, lockedUntil: 0 };

    if (!isBlocked) {
      if (useOracle()) {
        try {
          if (await ensureOracleSchema()) {
            const rows = await oracle.query(`SELECT FAIL_COUNT, LOCKED_UNTIL_MS FROM MANGA_USER_LOCKOUTS WHERE USERNAME = :u`, { u: key }, 1);
            const prevFails = rows[0] ? (Number(rows[0].FAIL_COUNT) || 0) : 0;
            const prevLocked = rows[0] ? (Number(rows[0].LOCKED_UNTIL_MS) || 0) : 0;
            const baseFails = prevLocked && prevLocked <= now ? 0 : prevFails;
            rec = { fails: baseFails + 1, lockedUntil: prevLocked > now ? prevLocked : 0 };
            if (rec.fails >= LOCK_AFTER_FAILS) rec.lockedUntil = now + LOCK_DURATION_MS;
            await oracle.execute(
              `MERGE INTO MANGA_USER_LOCKOUTS t
               USING (SELECT :u AS USERNAME FROM DUAL) s
               ON (t.USERNAME = s.USERNAME)
               WHEN MATCHED THEN UPDATE SET FAIL_COUNT = :f, LOCKED_UNTIL_MS = :l, UPDATED_AT = :ts
               WHEN NOT MATCHED THEN INSERT (USERNAME, FAIL_COUNT, LOCKED_UNTIL_MS, UPDATED_AT) VALUES (:u, :f, :l, :ts)`,
              { u: key, f: rec.fails, l: rec.lockedUntil, ts: new Date(now).toISOString() }
            );
          }
        } catch (e) {
          console.warn('[login-audit] Oracle lockout upsert failed:', e.message);
          rec.fails += 1;
          if (rec.fails >= LOCK_AFTER_FAILS) rec.lockedUntil = now + LOCK_DURATION_MS;
        }
      } else {
        rec.fails += 1;
        if (rec.fails >= LOCK_AFTER_FAILS) rec.lockedUntil = now + LOCK_DURATION_MS;
      }
      lockouts.set(key, rec);
    }

    const { browser, os: osName } = parseUserAgent(req?.headers?.['user-agent']);
    const entry = {
      id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
      sid: null,
      username: String(username || '').trim() || 'unknown',
      displayName: knownUser?.name || String(username || '').trim() || 'Unknown',
      role: knownUser?.role || 'Unknown',
      department: knownUser?.department || '',
      method,
      status: isBlocked ? 'blocked' : 'failed',
      failureReason: reason || (isBlocked ? 'Account locked after 5 failed attempts' : 'Invalid credentials'),
      signInAt: new Date(now).toISOString(),
      lastActivityAt: null,
      signedOutAt: null,
      ip: extractIp(req),
      browser,
      os: osName,
      hostMachine: THIS_HOST
    };
    logs.unshift(entry);
    if (!useOracle()) saveLogsSoon();
    else await insertLogOracle(entry, now);
    return { entry, lockedUntil: rec.lockedUntil > now ? rec.lockedUntil : 0, fails: rec.fails };
  }

  async function recordSuccess(user, sid, req, method) {
    const key = String(user.username || '').trim().toLowerCase();
    lockouts.delete(key);
    const now = Date.now();
    const { browser, os: osName } = parseUserAgent(req?.headers?.['user-agent']);
    const entry = {
      id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
      sid,
      username: user.username,
      displayName: user.name || user.username,
      role: user.role || 'User',
      department: user.department || '',
      method,
      status: 'active',
      failureReason: null,
      signInAt: new Date(now).toISOString(),
      lastActivityAt: new Date(now).toISOString(),
      signedOutAt: null,
      ip: extractIp(req),
      browser,
      os: osName,
      hostMachine: THIS_HOST
    };
    logs.unshift(entry);
    lastTouchMs.set(sid, now);
    if (!useOracle()) {
      saveLogsSoon();
    } else {
      await Promise.all([
        insertLogOracle(entry, now),
        oracle.execute(`DELETE FROM MANGA_USER_LOCKOUTS WHERE USERNAME = :u`, { u: key }).catch(() => {})
      ]);
    }
    return entry;
  }

  function touchSession(sid) {
    if (!sid) return;
    const now = Date.now();
    const prev = lastTouchMs.get(sid) || 0;
    if (now - prev < 15000) return;
    lastTouchMs.set(sid, now);
    const nowIso = new Date(now).toISOString();

    const entry = logs.find(l => l.sid === sid && !l.signedOutAt);
    if (entry) {
      entry.lastActivityAt = nowIso;
      if (!useOracle()) saveLogsSoon();
    }
    if (useOracle()) {
      ensureOracleSchema().then(ok => {
        if (!ok) return;
        return oracle.execute(
          `UPDATE MANGA_USER_LOGIN_LOGS SET LAST_ACTIVITY_AT = :ts WHERE SESSION_ID = :sid AND SIGNED_OUT_AT IS NULL`,
          { ts: nowIso, sid }
        );
      }).catch(() => {});
    }
  }

  async function recordLogout(sid) {
    if (!sid) return;
    lastTouchMs.delete(sid);
    const nowIso = new Date().toISOString();
    const entry = logs.find(l => l.sid === sid && !l.signedOutAt);
    if (entry) {
      entry.signedOutAt = nowIso;
      entry.lastActivityAt = nowIso;
      entry.status = 'signed_out';
      if (!useOracle()) saveLogsSoon();
    }
    if (useOracle()) {
      try {
        if (await ensureOracleSchema()) {
          await oracle.execute(
            `UPDATE MANGA_USER_LOGIN_LOGS SET SIGNED_OUT_AT = :ts, LAST_ACTIVITY_AT = :ts, STATUS = 'signed_out' WHERE SESSION_ID = :sid AND SIGNED_OUT_AT IS NULL`,
            { ts: nowIso, sid }
          );
        }
      } catch (e) {
        console.warn('[login-audit] Oracle recordLogout failed:', e.message);
      }
    }
  }

  async function forceSignOut(logId, byUsername = 'admin') {
    const id = String(logId || '').trim();
    if (!id) return null;
    const nowIso = new Date().toISOString();
    const note = `Signed out by ${String(byUsername || 'admin').slice(0, 80)}`;
    let targetSid = null;
    let targetUser = '';

    const localEntry = logs.find(l => l.id === id);
    if (localEntry) {
      targetSid = localEntry.sid || null;
      targetUser = localEntry.username || '';
      localEntry.signedOutAt = nowIso;
      localEntry.lastActivityAt = nowIso;
      localEntry.status = 'signed_out';
      localEntry.failureReason = note;
      if (!useOracle()) saveLogsSoon();
    }

    if (useOracle()) {
      try {
        if (await ensureOracleSchema()) {
          const rows = await oracle.query(
            `SELECT SESSION_ID, USERNAME FROM MANGA_USER_LOGIN_LOGS WHERE LOG_ID = :id`,
            { id }, 1
          );
          if (!rows.length && !localEntry) return null;
          if (rows[0]) {
            targetSid = rows[0].SESSION_ID || targetSid;
            targetUser = rows[0].USERNAME || targetUser;
          }
          await oracle.execute(
            `UPDATE MANGA_USER_LOGIN_LOGS SET SIGNED_OUT_AT = :ts, LAST_ACTIVITY_AT = :ts, STATUS = 'signed_out', FAILURE_REASON = :note WHERE LOG_ID = :id`,
            { ts: nowIso, note, id }
          );
        }
      } catch (e) {
        console.warn('[login-audit] Oracle forceSignOut failed:', e.message);
      }
    } else if (!localEntry) {
      return null;
    }

    if (targetSid) {
      sessions.delete(targetSid);
      lastTouchMs.delete(targetSid);
      revokedCache.set(targetSid, { checkedAt: Date.now(), revoked: true });
    }
    return { ok: true, logId: id, sid: targetSid, username: targetUser };
  }

  async function isSessionRevoked(sid) {
    if (!sid) return false;
    const cached = revokedCache.get(sid);
    const now = Date.now();
    if (cached && (cached.revoked || now - cached.checkedAt < 5000)) return cached.revoked;
    if (useOracle()) {
      try {
        if (await ensureOracleSchema()) {
          const rows = await oracle.query(
            `SELECT STATUS FROM MANGA_USER_LOGIN_LOGS WHERE SESSION_ID = :sid AND ROWNUM = 1`,
            { sid }, 1
          );
          const revoked = rows[0]?.STATUS === 'signed_out';
          revokedCache.set(sid, { checkedAt: now, revoked });
          return revoked;
        }
      } catch {}
    }
    const localEntry = logs.find(l => l.sid === sid);
    const revoked = localEntry?.status === 'signed_out';
    revokedCache.set(sid, { checkedAt: now, revoked });
    return revoked;
  }

  function computeStatus(entry, now) {
    if (entry.status === 'failed' || entry.status === 'blocked') return entry.status;
    if (entry.signedOutAt || entry.status === 'signed_out') return 'signed_out';
    const signInMs = Date.parse(entry.signInAt) || now;
    if (now - signInMs > SESSION_LIFETIME_MS) return 'expired';
    // If this session belongs to THIS server instance, verify it still exists in memory
    const isLocalOrigin = !useOracle() || (entry.hostMachine && entry.hostMachine === THIS_HOST);
    if (isLocalOrigin && entry.sid && !sessions.has(entry.sid)) return 'expired';
    const lastAct = Date.parse(entry.lastActivityAt || entry.signInAt) || signInMs;
    if (now - lastAct > IDLE_THRESHOLD_MS) return 'idle';
    return 'active';
  }

  function computeDurationMs(entry, liveStatus, now) {
    if (liveStatus === 'failed' || liveStatus === 'blocked') return null;
    const start = Date.parse(entry.signInAt) || now;
    const end = entry.signedOutAt
      ? Date.parse(entry.signedOutAt)
      : (liveStatus === 'expired'
          ? Math.min(Date.parse(entry.lastActivityAt || entry.signInAt) || start, start + SESSION_LIFETIME_MS)
          : now);
    return Math.max(0, (end || start) - start);
  }

  function enrichEntries(rawList, currentSid = null) {
    const now = Date.now();
    return rawList.map(entry => {
      const status = computeStatus(entry, now);
      const durationMs = computeDurationMs(entry, status, now);
      return {
        id: entry.id,
        username: entry.username,
        displayName: entry.displayName || entry.username,
        role: entry.role || 'User',
        department: entry.department || '',
        method: entry.method || 'Local password',
        status,
        failureReason: entry.failureReason || null,
        signInAt: entry.signInAt,
        lastActivityAt: entry.lastActivityAt,
        signedOutAt: entry.signedOutAt,
        durationMs,
        ip: entry.ip || '127.0.0.1',
        browser: entry.browser || 'Browser',
        os: entry.os || 'Other',
        isCurrentSession: !!(currentSid && entry.sid && entry.sid === currentSid && (status === 'active' || status === 'idle'))
      };
    });
  }

  async function loadAllLogsFromSource() {
    if (useOracle()) {
      try {
        if (await ensureOracleSchema()) {
          const rows = await oracle.query(
            `SELECT * FROM (
               SELECT LOG_ID, SESSION_ID, USERNAME, DISPLAY_NAME, USER_ROLE, DEPARTMENT, AUTH_METHOD, STATUS, FAILURE_REASON,
                      SIGN_IN_AT, LAST_ACTIVITY_AT, SIGNED_OUT_AT, IP_ADDRESS, BROWSER, OS_NAME, HOST_MACHINE
               FROM MANGA_USER_LOGIN_LOGS
               ORDER BY SIGN_IN_MS DESC
             ) WHERE ROWNUM <= :lim`,
            { lim: MAX_LOGS }, MAX_LOGS
          );
          return rows.map(rowToEntry);
        }
      } catch (e) {
        console.warn('[login-audit] Oracle loadAllLogs fallback:', e.message);
      }
    }
    return logs;
  }

  async function loadActiveLockoutsFromSource(now) {
    if (useOracle()) {
      try {
        if (await ensureOracleSchema()) {
          const rows = await oracle.query(
            `SELECT USERNAME, FAIL_COUNT, LOCKED_UNTIL_MS FROM MANGA_USER_LOCKOUTS WHERE LOCKED_UNTIL_MS > :now`,
            { now }, 200
          );
          return rows.map(r => {
            const lockedUntil = Number(r.LOCKED_UNTIL_MS) || 0;
            return {
              username: r.USERNAME,
              fails: Number(r.FAIL_COUNT) || 0,
              lockedUntil: new Date(lockedUntil).toISOString(),
              unlocksAt: pktTimeHHMM(lockedUntil)
            };
          });
        }
      } catch (e) {
        console.warn('[login-audit] Oracle loadLockouts fallback:', e.message);
      }
    }
    const lockedAccounts = [];
    for (const [uname, rec] of lockouts.entries()) {
      if (rec.lockedUntil && rec.lockedUntil > now) {
        lockedAccounts.push({
          username: uname,
          fails: rec.fails,
          lockedUntil: new Date(rec.lockedUntil).toISOString(),
          unlocksAt: pktTimeHHMM(rec.lockedUntil)
        });
      }
    }
    return lockedAccounts;
  }

  async function getDashboardData(currentSid = null) {
    const now = Date.now();
    const [rawLogs, lockedAccounts] = await Promise.all([
      loadAllLogsFromSource(),
      loadActiveLockoutsFromSource(now)
    ]);
    const all = enrichEntries(rawLogs, currentSid);
    const todayPkt = pktDateStr(new Date(now).toISOString());
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

    const activeSessions = all.filter(l => l.status === 'active');
    const idleSessions = all.filter(l => l.status === 'idle');
    const onlineUsers = new Set([...activeSessions, ...idleSessions].map(l => l.username.toLowerCase()));

    const signInsToday = all.filter(l => pktDateStr(l.signInAt) === todayPkt && l.status !== 'failed' && l.status !== 'blocked');
    const failedToday = all.filter(l => pktDateStr(l.signInAt) === todayPkt && (l.status === 'failed' || l.status === 'blocked'));

    const last7Success = all.filter(l => (Date.parse(l.signInAt) || 0) >= sevenDaysAgo && l.status !== 'failed' && l.status !== 'blocked');
    const distinctUsers7d = new Set(last7Success.map(l => l.username.toLowerCase())).size;
    const durations7d = last7Success.map(l => l.durationMs).filter(d => typeof d === 'number' && d >= 0);
    const avgSessionMs = durations7d.length ? Math.round(durations7d.reduce((a, b) => a + b, 0) / durations7d.length) : 0;

    // 14-day daily chart in PKT
    const dailyMap = new Map();
    for (let i = 13; i >= 0; i--) {
      const dStr = pktDateStr(new Date(now - i * 86400000).toISOString());
      dailyMap.set(dStr, { date: dStr, success: 0, failed: 0 });
    }
    for (const l of all) {
      const dStr = pktDateStr(l.signInAt);
      const bucket = dailyMap.get(dStr);
      if (!bucket) continue;
      if (l.status === 'failed' || l.status === 'blocked') bucket.failed += 1;
      else bucket.success += 1;
    }

    const failByUserMap = new Map();
    for (const l of all) {
      if ((l.status === 'failed' || l.status === 'blocked') && (Date.parse(l.signInAt) || 0) >= sevenDaysAgo) {
        failByUserMap.set(l.username, (failByUserMap.get(l.username) || 0) + 1);
      }
    }
    const failedByUsername = [...failByUserMap.entries()].map(([username, count]) => ({ username, count })).sort((a, b) => b.count - a.count).slice(0, 8);

    const methodCounts = {};
    for (const l of last7Success) {
      methodCounts[l.method] = (methodCounts[l.method] || 0) + 1;
    }

    return {
      summary: {
        usersOnline: onlineUsers.size,
        activeSessions: activeSessions.length,
        idleSessions: idleSessions.length,
        signInsToday: signInsToday.length,
        distinctUsers7d,
        failedToday: failedToday.length,
        lockedCount: lockedAccounts.length,
        avgSessionMs
      },
      daily14: [...dailyMap.values()],
      securityWatch: {
        lockedAccounts,
        failedByUsername,
        methodCounts
      },
      logs: all.slice(0, 500),
      filters: {
        users: [...new Set(all.map(l => l.username).filter(Boolean))].sort(),
        roles: [...new Set(all.map(l => l.role).filter(Boolean))].sort(),
        ips: [...new Set(all.map(l => l.ip).filter(Boolean))].sort(),
        methods: [...new Set(all.map(l => l.method).filter(Boolean))].sort()
      },
      storage: useOracle() && oracleSchemaReady ? 'oracle' : 'local'
    };
  }

  async function getMyHistory(username, currentSid = null) {
    const target = String(username || '').trim().toLowerCase();
    if (useOracle()) {
      try {
        if (await ensureOracleSchema()) {
          const rows = await oracle.query(
            `SELECT * FROM (
               SELECT LOG_ID, SESSION_ID, USERNAME, DISPLAY_NAME, USER_ROLE, DEPARTMENT, AUTH_METHOD, STATUS, FAILURE_REASON,
                      SIGN_IN_AT, LAST_ACTIVITY_AT, SIGNED_OUT_AT, IP_ADDRESS, BROWSER, OS_NAME, HOST_MACHINE
               FROM MANGA_USER_LOGIN_LOGS
               WHERE LOWER(USERNAME) = :u
               ORDER BY SIGN_IN_MS DESC
             ) WHERE ROWNUM <= 25`,
            { u: target }, 25
          );
          return enrichEntries(rows.map(rowToEntry), currentSid);
        }
      } catch (e) {
        console.warn('[login-audit] Oracle getMyHistory fallback:', e.message);
      }
    }
    return enrichEntries(logs, currentSid).filter(l => l.username.toLowerCase() === target).slice(0, 25);
  }

  function getEffectiveRights(username, role) {
    const defaults = roleDefaults(role);
    const isAdmin = String(role || 'User').toUpperCase() === 'ADMIN';
    const saved = userRights[String(username || '').trim().toLowerCase()] || {};
    const effective = { ...defaults };
    let diffCount = 0;
    for (const mod of RIGHTS_MODULES) {
      if (mod.adminOnly && !isAdmin) {
        effective[mod.key] = 'none';
        continue;
      }
      if (saved[mod.key] && mod.levels.includes(saved[mod.key])) {
        effective[mod.key] = saved[mod.key];
      }
      if (effective[mod.key] !== defaults[mod.key]) diffCount += 1;
    }
    return { effective, defaults, custom: saved, diffCount, modules: RIGHTS_MODULES };
  }

  async function setUserRights(username, role, incoming, updatedBy = 'admin') {
    const key = String(username || '').trim().toLowerCase();
    const defaults = roleDefaults(role);
    const isAdmin = String(role || 'User').toUpperCase() === 'ADMIN';
    const custom = {};
    for (const mod of RIGHTS_MODULES) {
      if (mod.adminOnly && !isAdmin) continue;
      const val = incoming[mod.key];
      if (val && mod.levels.includes(val) && val !== defaults[mod.key]) {
        custom[mod.key] = val;
      }
    }
    if (Object.keys(custom).length) userRights[key] = custom;
    else delete userRights[key];

    if (useOracle()) {
      try {
        if (await ensureOracleSchema()) {
          if (Object.keys(custom).length) {
            await oracle.execute(
              `MERGE INTO MANGA_USER_RIGHTS t
               USING (SELECT :u AS USERNAME FROM DUAL) s
               ON (t.USERNAME = s.USERNAME)
               WHEN MATCHED THEN UPDATE SET RIGHTS_JSON = :j, UPDATED_BY = :updatedBy, UPDATED_AT = :ts
               WHEN NOT MATCHED THEN INSERT (USERNAME, RIGHTS_JSON, UPDATED_BY, UPDATED_AT) VALUES (:u, :j, :updatedBy, :ts)`,
              { u: key, j: JSON.stringify(custom), updatedBy: String(updatedBy || 'admin').slice(0, 150), ts: new Date().toISOString() }
            );
          } else {
            await oracle.execute(`DELETE FROM MANGA_USER_RIGHTS WHERE USERNAME = :u`, { u: key });
          }
          rightsSyncedAt = Date.now();
        }
      } catch (e) {
        console.warn('[login-audit] Oracle setUserRights failed:', e.message);
      }
    } else {
      saveRightsLocal();
    }
    return getEffectiveRights(username, role);
  }

  return {
    init: ensureOracleSchema,
    syncRights: syncRightsFromOracle,
    checkLock,
    unlockUser,
    recordFailure,
    recordSuccess,
    touchSession,
    recordLogout,
    forceSignOut,
    isSessionRevoked,
    getDashboardData,
    getMyHistory,
    getEffectiveRights,
    setUserRights,
    RIGHTS_MODULES
  };
}

module.exports = { createLoginAudit, RIGHTS_MODULES, roleDefaults };
