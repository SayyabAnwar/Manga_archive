'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000; // 12 hours
const IDLE_THRESHOLD_MS = 15 * 60 * 1000;        // 15 minutes
const LOCK_AFTER_FAILS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;         // 15 minutes
const MAX_LOGS = 2000;

const RIGHTS_MODULES = [
  { key: 'reports',    label: 'Progress Report',        desc: 'KPIs, scan charts, pending & archived drill-downs',     levels: ['none', 'view'] },
  { key: 'home',       label: 'Executive Dashboard',    desc: 'KPI cards, daily trend line chart, latest archives',    levels: ['none', 'view'] },
  { key: 'records',    label: 'Manga_All_Record',       desc: 'Archive register, filters, create/edit/delete records', levels: ['none', 'view', 'edit', 'full'] },
  { key: 'search',     label: 'Extended Search',        desc: 'Multi-filter archive search & direct Oracle links',     levels: ['none', 'view'] },
  { key: 'movements',  label: 'File In And Out',        desc: 'Log file time-in/out, handover & remarks',              levels: ['none', 'view', 'edit', 'full'] },
  { key: 'department', label: 'Department Wise Record', desc: 'Department & user-wise totals and scoped drill-downs',  levels: ['none', 'view'] },
  { key: 'workflow',   label: 'Workflow Designer',      desc: 'View & customize archiving workflow steps and SLAs',    levels: ['none', 'view', 'edit'] },
  { key: 'users',      label: 'User Management',        desc: 'Manage application users, roles & per-tab rights',      levels: ['none', 'view', 'edit', 'full'] },
  { key: 'login-logs', label: 'User Login Log',         desc: 'Admin-only sign-in audit log, sessions & security',     levels: ['none', 'view'], adminOnly: true },
  { key: 'ai',         label: 'AI Assistant',           desc: 'Ask AI chat panel & animated guided tour',              levels: ['none', 'view'] }
];

function roleDefaults(role) {
  const isAdmin = String(role || 'User').toUpperCase() === 'ADMIN';
  if (isAdmin) {
    return {
      reports: 'view',
      home: 'view',
      records: 'full',
      search: 'view',
      movements: 'full',
      department: 'view',
      workflow: 'edit',
      users: 'full',
      'login-logs': 'view',
      ai: 'view'
    };
  }
  return {
    reports: 'none',
    home: 'none',
    records: 'view',
    search: 'view',
    movements: 'none',
    department: 'view',
    workflow: 'none',
    users: 'none',
    'login-logs': 'none',
    ai: 'view'
  };
}

function parseUserAgent(ua) {
  const s = String(ua || '');
  if (!s) return { browser: 'API client', os: 'Other' };
  let browser = 'Browser';
  let m;
  if ((m = s.match(/Edg\/(\d+)/))) browser = `Edge ${m[1]}`;
  else if ((m = s.match(/OPR\/(\d+)/))) browser = `Opera ${m[1]}`;
  else if ((m = s.match(/Chrome\/(\d+)/))) browser = `Chrome ${m[1]}`;
  else if ((m = s.match(/Firefox\/(\d+)/))) browser = `Firefox ${m[1]}`;
  else if ((m = s.match(/Version\/(\d+).*Safari/))) browser = `Safari ${m[1]}`;
  else if (/curl|powershell|node|postman|insomnia/i.test(s)) browser = 'API client';

  let osName = 'Other';
  if (/Windows NT 10\.0/i.test(s)) osName = 'Windows 10/11';
  else if (/Windows/i.test(s)) osName = 'Windows';
  else if (/Android/i.test(s)) osName = 'Android';
  else if (/iPhone|iPad|iOS/i.test(s)) osName = 'iOS';
  else if (/Mac OS X/i.test(s)) osName = 'macOS';
  else if (/Linux/i.test(s)) osName = 'Linux';
  return { browser, os: osName };
}

function extractIp(req) {
  const xff = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const raw = xff || req?.socket?.remoteAddress || '127.0.0.1';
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

function createLoginAudit({ dataDir, sessions }) {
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
  let saveTimer = null;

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

  function saveRights() {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const tmp = rightsFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(userRights, null, 2));
      fs.renameSync(tmp, rightsFile);
    } catch (e) { console.warn('[login-audit] could not save rights:', e.message); }
  }

  function checkLock(username) {
    const key = String(username || '').trim().toLowerCase();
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

  function unlockUser(username) {
    const key = String(username || '').trim().toLowerCase();
    lockouts.delete(key);
  }

  function recordFailure(username, req, method, reason, knownUser = null, isBlocked = false) {
    const key = String(username || '').trim().toLowerCase();
    const now = Date.now();
    let rec = lockouts.get(key) || { fails: 0, lockedUntil: 0 };
    if (!isBlocked) {
      rec.fails += 1;
      if (rec.fails >= LOCK_AFTER_FAILS) {
        rec.lockedUntil = now + LOCK_DURATION_MS;
      }
      lockouts.set(key, rec);
    }
    const { browser, os } = parseUserAgent(req?.headers?.['user-agent']);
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
      os
    };
    logs.unshift(entry);
    saveLogsSoon();
    return { entry, lockedUntil: rec.lockedUntil > now ? rec.lockedUntil : 0, fails: rec.fails };
  }

  function recordSuccess(user, sid, req, method) {
    const key = String(user.username || '').trim().toLowerCase();
    lockouts.delete(key);
    const now = Date.now();
    const { browser, os } = parseUserAgent(req?.headers?.['user-agent']);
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
      os
    };
    logs.unshift(entry);
    saveLogsSoon();
    return entry;
  }

  function touchSession(sid) {
    if (!sid) return;
    const nowIso = new Date().toISOString();
    const entry = logs.find(l => l.sid === sid && !l.signedOutAt);
    if (entry) {
      const prev = Date.parse(entry.lastActivityAt || entry.signInAt) || 0;
      if (Date.now() - prev > 15000) {
        entry.lastActivityAt = nowIso;
        saveLogsSoon();
      }
    }
  }

  function recordLogout(sid) {
    if (!sid) return;
    const entry = logs.find(l => l.sid === sid && !l.signedOutAt);
    if (entry) {
      const nowIso = new Date().toISOString();
      entry.signedOutAt = nowIso;
      entry.lastActivityAt = nowIso;
      entry.status = 'signed_out';
      saveLogsSoon();
    }
  }

  function computeStatus(entry, now) {
    if (entry.status === 'failed' || entry.status === 'blocked') return entry.status;
    if (entry.signedOutAt || entry.status === 'signed_out') return 'signed_out';
    const liveSession = entry.sid ? sessions.get(entry.sid) : null;
    const signInMs = Date.parse(entry.signInAt) || now;
    if (!liveSession || now - signInMs > SESSION_LIFETIME_MS) return 'expired';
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

  function enrichedLogs(currentSid = null) {
    const now = Date.now();
    return logs.map(entry => {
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

  function getDashboardData(currentSid = null) {
    const now = Date.now();
    const all = enrichedLogs(currentSid);
    const todayStr = pktDateStr(new Date(now).toISOString());
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

    const activeSessions = all.filter(l => l.status === 'active');
    const idleSessions = all.filter(l => l.status === 'idle');
    const onlineUsers = new Set([...activeSessions, ...idleSessions].map(l => l.username.toLowerCase()));

    const signInsToday = all.filter(l => !['failed', 'blocked'].includes(l.status) && pktDateStr(l.signInAt) === todayStr);
    const failedToday = all.filter(l => ['failed', 'blocked'].includes(l.status) && pktDateStr(l.signInAt) === todayStr);
    const last7Success = all.filter(l => !['failed', 'blocked'].includes(l.status) && (Date.parse(l.signInAt) || 0) >= sevenDaysAgo);
    const distinctUsers7d = new Set(last7Success.map(l => l.username.toLowerCase())).size;

    const durations7d = last7Success.map(l => l.durationMs).filter(v => Number.isFinite(v) && v >= 0);
    const avgSessionMs = durations7d.length ? Math.round(durations7d.reduce((a, b) => a + b, 0) / durations7d.length) : 0;

    // 14-day daily chart (PKT dates)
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

    // Security watch: locked accounts + failed attempts by username (7d) + sign-in methods (7d)
    const lockedAccounts = [];
    for (const [uname, rec] of lockouts.entries()) {
      if (rec.lockedUntil && rec.lockedUntil > now) {
        lockedAccounts.push({ username: uname, fails: rec.fails, lockedUntil: new Date(rec.lockedUntil).toISOString(), unlocksAt: pktTimeHHMM(rec.lockedUntil) });
      }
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
      }
    };
  }

  function getMyHistory(username, currentSid = null) {
    const target = String(username || '').trim().toLowerCase();
    return enrichedLogs(currentSid).filter(l => l.username.toLowerCase() === target).slice(0, 25);
  }

  function getEffectiveRights(username, role) {
    const defaults = roleDefaults(role);
    const isAdmin = String(role || 'User').toUpperCase() === 'ADMIN';
    const saved = userRights[String(username || '').trim().toLowerCase()] || {};
    const effective = { ...defaults };
    for (const mod of RIGHTS_MODULES) {
      if (mod.adminOnly && !isAdmin) {
        effective[mod.key] = 'none';
        continue;
      }
      if (saved[mod.key] && mod.levels.includes(saved[mod.key])) {
        effective[mod.key] = saved[mod.key];
      }
    }
    return { defaults, effective, custom: saved, modules: RIGHTS_MODULES };
  }

  function setUserRights(username, role, incoming, actorUsername) {
    const key = String(username || '').trim().toLowerCase();
    const defaults = roleDefaults(role);
    const isAdmin = String(role || 'User').toUpperCase() === 'ADMIN';
    if (!incoming || incoming.reset) {
      delete userRights[key];
      saveRights();
      return getEffectiveRights(username, role);
    }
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
    saveRights();
    return getEffectiveRights(username, role);
  }

  return {
    checkLock,
    unlockUser,
    recordFailure,
    recordSuccess,
    touchSession,
    recordLogout,
    getDashboardData,
    getMyHistory,
    getEffectiveRights,
    setUserRights,
    RIGHTS_MODULES
  };
}

module.exports = { createLoginAudit, RIGHTS_MODULES, roleDefaults };
