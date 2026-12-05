'use strict';
/*
 * Fast summary, detail & 5-minute cron cache service for Manga Archive.
 *
 * Performance layers:
 *  1. Oracle Materialized Views (MV_MANGA_*) refreshed every 5 min by DBMS_SCHEDULER
 *     (MANGA_MV_REFRESH_JOB) -> queries run locally in DATACENT in ~10-20ms instead of
 *     24s DBLink scans. Automatic fallback to remote DBLink if MVs are not installed.
 *  2. Stale-while-revalidate (SWR) in-memory + disk-persisted cache (data/live-cache.json).
 *  3. Node.js 5-minute Cron Job that proactively refreshes all summary, pending, archive
 *     breakdown, and bootstrap records caches so every login & page load is < 1 second.
 */

const SUMMARY_PARTS = ['archive', 'scan', 'pending', 'mine'];
const PART_TTL_MS = 5 * 60 * 1000;
const CRON_INTERVAL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 500;
const KEEP_WARM_MS = 60 * 60 * 1000;
const FORGET_MS = 4 * 60 * 60 * 1000;
const PERSIST_EVERY_MS = 15 * 1000;

const PAGES_SQL = "CASE WHEN REGEXP_LIKE(TRIM(M.FLD6),'^[0-9]+$') THEN TO_NUMBER(TRIM(M.FLD6)) ELSE 0 END";
const ARCHIVE_FROM = 'MA_STORE_SAYYAB_DB_PROD_SA_9@EASYARCPROD_DB M LEFT JOIN DOC14@EASYARCPROD_DB D ON D.DOCID=M.DOCID';
const PENDING_FROM = "DLCFILE@DOC5PROD_DB F JOIN DLCFIELD@DOC5PROD_DB PG ON PG.TO_DLCFILE=F.M_OID AND UPPER(PG.NAME)='PAGE_COUNT' JOIN DLCFILEUSERDATA@DOC5PROD_DB UD ON UD.TO_DLCFILE=F.M_OID JOIN DLCWORKFLOWSTEP@DOC5PROD_DB WFS ON WFS.ID=UD.LASTWORKFLOWSTEPID LEFT JOIN DLCFIELD@DOC5PROD_DB SU ON SU.TO_DLCFILE=F.M_OID AND UPPER(SU.NAME)='SCAN_USERNAME'";
const PENDING_WHERE = "UPPER(F.MULTILANGLABEL) LIKE '%MANGA STORE%' AND F.INCIRCULATION=1 AND WFS.FINISHDATE IS NULL";
const REQUIRED_MVS = [
  'MV_MANGA_ARCHIVE_SUMMARY',
  'MV_MANGA_ARCHIVE_FOLDERS',
  'MV_MANGA_ARCHIVE_RECORDS',
  'MV_MANGA_SCAN_DAILY',
  'MV_MANGA_PENDING_FILES'
];
const lower = v => String(v || '').toLowerCase();

function createSummaryService({ oracle, liveCacheGet, liveCacheSet, staleResult, log = console }) {
  const store = new Map();
  const lastPersist = new Map();
  let mvState = { checkedAt: 0, available: new Set(), job: null, promise: null };

  async function detectMviews(force = false) {
    if (!oracle.enabled()) return new Set();
    if (!force && mvState.checkedAt && Date.now() - mvState.checkedAt < 5 * 60 * 1000) {
      return mvState.available;
    }
    if (mvState.promise) return mvState.promise;
    mvState.promise = (async () => {
      try {
        const [mvRows, jobRows] = await Promise.all([
          oracle.query(`SELECT MVIEW_NAME, LAST_REFRESH_DATE, STALENESS FROM USER_MVIEWS WHERE MVIEW_NAME LIKE 'MV_MANGA_%'`, {}, 20),
          oracle.query(`SELECT JOB_NAME, STATE, REPEAT_INTERVAL, LAST_START_DATE, NEXT_RUN_DATE FROM USER_SCHEDULER_JOBS WHERE JOB_NAME = 'MANGA_MV_REFRESH_JOB'`, {}, 5).catch(() => [])
        ]);
        const set = new Set(mvRows.map(r => String(r.MVIEW_NAME || '').toUpperCase()));
        mvState = {
          checkedAt: Date.now(),
          available: set,
          mviews: mvRows.map(r => ({
            name: r.MVIEW_NAME,
            lastRefreshDate: r.LAST_REFRESH_DATE || null,
            staleness: r.STALENESS || null
          })),
          job: jobRows[0] || null,
          promise: null
        };
        return set;
      } catch {
        mvState.promise = null;
        return mvState.available;
      }
    })();
    return mvState.promise;
  }

  async function hasMview(name) {
    const set = await detectMviews();
    return set.has(String(name || '').toUpperCase());
  }

  function persist(key, value) {
    if (!key) return;
    const now = Date.now();
    if (now - (lastPersist.get(key) || 0) < PERSIST_EVERY_MS) return;
    lastPersist.set(key, now);
    try { liveCacheSet(key, value); } catch (e) { log.warn('[cache] could not save ' + key + ' - ' + e.message); }
  }

  function evictOldest() {
    let oldestKey = null, oldest = Infinity;
    for (const [k, e] of store) if (!e.promise && e.last < oldest) { oldest = e.last; oldestKey = k; }
    if (oldestKey) store.delete(oldestKey);
  }

  function refresh(e) {
    if (e.promise) return e.promise;
    e.promise = Promise.resolve().then(e.loader).then(
      value => { e.value = value; e.at = Date.now(); e.error = null; persist(e.persistKey, value); return value; },
      error => { e.error = error; throw error; }
    ).finally(() => { e.promise = null; });
    return e.promise;
  }

  // Stale-while-revalidate cache. Fresh -> memory. Stale -> answer now, refresh in background. Empty -> wait once.
  function swr(key, ttl, loader, persistKey) {
    const now = Date.now();
    let e = store.get(key);
    if (!e) {
      if (store.size >= MAX_ENTRIES) evictOldest();
      e = { value: undefined, at: 0, promise: null, last: now, servedStale: false, error: null };
      store.set(key, e);
      if (persistKey) {
        const saved = liveCacheGet(persistKey);
        if (saved && saved.value !== undefined) { e.value = saved.value; e.at = Date.parse(saved.savedAt) || 0; }
      }
    }
    e.last = now; e.loader = loader; e.ttl = ttl; e.persistKey = persistKey;
    if (e.value !== undefined && now - e.at < ttl) { e.servedStale = false; return Promise.resolve(e.value); }
    if (e.value !== undefined) {
      e.servedStale = true;
      refresh(e).catch(err => log.warn('[cache] background refresh failed - ' + err.message));
      return Promise.resolve(e.value);
    }
    e.servedStale = false;
    return refresh(e);
  }

  const has = key => { const e = store.get(key); return !!e && e.value !== undefined && Date.now() - e.at < e.ttl; };
  function invalidate(prefix) {
    for (const k of [...store.keys()]) if (!prefix || k.startsWith(prefix)) store.delete(k);
    if (!prefix) lastPersist.clear();
  }
  // Mark entries stale WITHOUT wiping cached values, so users never see a disconnect during cron refresh.
  function markAllStale() {
    for (const e of store.values()) e.at = 0;
  }
  const wasStale = key => !!store.get(key)?.servedStale;
  const flag = (key, value) => (wasStale(key) && value && typeof value === 'object' && !Array.isArray(value)) ? { ...value, refreshing: true } : value;

  const timer = setInterval(async () => {
    const now = Date.now();
    for (const [key, e] of [...store]) {
      if (now - e.last > FORGET_MS) { store.delete(key); continue; }
      if (now - e.last < KEEP_WARM_MS && !e.promise && e.loader && now - e.at > e.ttl * 0.75) {
        try { await refresh(e); } catch (err) { log.warn('[cache] keep-warm failed - ' + err.message); }
      }
    }
  }, 60 * 1000);
  if (timer.unref) timer.unref();

  function scopeFor(user) {
    const admin = String(user.role || 'User').toUpperCase() === 'ADMIN';
    return {
      admin,
      mvScope: admin ? '1=1' : '(:department IS NOT NULL AND UPPER(TRIM(DEPARTMENT))=UPPER(TRIM(:department)))',
      scope: admin ? '1=1' : '(:department IS NOT NULL AND UPPER(TRIM(M.FLD18))=UPPER(TRIM(:department)))',
      scopeBinds: admin ? {} : { department: user.department || null },
      workflowScope: admin ? '1=1' : 'LOWER(TRIM(SU.SHORTVALUE))=LOWER(TRIM(:username))',
      mvPendingScope: admin
        ? '1=1'
        : '(:department IS NOT NULL AND (UPPER(TRIM(DEPARTMENT_NAME))=UPPER(TRIM(:department)) OR UPPER(TRIM(DOCUMENT_DEPARTMENT))=UPPER(TRIM(:department)) OR LOWER(TRIM(SCAN_USERNAME))=LOWER(TRIM(:username))))',
      mvPendingBinds: admin ? {} : { department: user.department || null, username: user.username || '' },
      workflowBinds: admin ? {} : { username: user.username }
    };
  }

  const isAdmin = user => String(user?.role || 'User').toUpperCase() === 'ADMIN';
  const partKey = (user, part) => (isAdmin(user) && part !== 'mine')
    ? ['summary-part:v2', part, 'admin'].join('|')
    : ['summary-part:v2', part, user.role, user.username, user.department, user.subDepartment].map(lower).join('|');
  const summaryPersistKey = (user, dashboardOnly) => isAdmin(user)
    ? 'summary:' + ['v6', 'admin', dashboardOnly ? 'dashboard' : 'full'].join('|')
    : 'summary:' + ['v6', user.role, user.username, user.department, user.subDepartment, dashboardOnly ? 'dashboard' : 'full'].map(lower).join('|');

  const loaders = {
    async archive(user) {
      const { scope, mvScope, scopeBinds } = scopeFor(user);
      const useMv = await hasMview('MV_MANGA_ARCHIVE_SUMMARY');
      const sql = useMv
        ? `SELECT DEPARTMENT, USERNAME, LOCATION, TOTAL_FILES, TOTAL_PAGES FROM MV_MANGA_ARCHIVE_SUMMARY WHERE ${mvScope}`
        : `SELECT M.FLD18 AS DEPARTMENT, D.FLD21 AS USERNAME, D.FLD12 AS LOCATION, COUNT(*) AS TOTAL_FILES, SUM(${PAGES_SQL}) AS TOTAL_PAGES FROM ${ARCHIVE_FROM} WHERE ${scope} GROUP BY M.FLD18, D.FLD21, D.FLD12`;
      const rows = await oracle.query(sql, scopeBinds, 20000);
      const byDept = {}, byUser = {}, userDepartments = {}, deptSet = new Set(), locSet = new Set();
      let archivedPages = 0, archivedFiles = 0;
      for (const r of rows) {
        const pages = Number(r.TOTAL_PAGES) || 0, files = Number(r.TOTAL_FILES) || 0;
        const dept = r.DEPARTMENT || 'N/A';
        byDept[dept] = (byDept[dept] || 0) + pages;
        archivedPages += pages; archivedFiles += files;
        if (r.DEPARTMENT) deptSet.add(r.DEPARTMENT);
        if (r.LOCATION) locSet.add(r.LOCATION);
        if (r.USERNAME) {
          const name = String(r.USERNAME).trim();
          byUser[name] = (byUser[name] || 0) + pages;
          const list = userDepartments[name] || (userDepartments[name] = []);
          if (r.DEPARTMENT && !list.includes(r.DEPARTMENT)) list.push(r.DEPARTMENT);
        }
      }
      return {
        archivedPages,
        archivedFiles,
        totalRecords: archivedFiles,
        byDept,
        byUser,
        userDepartments,
        departments: [...deptSet].sort(),
        locations: [...locSet].sort(),
        mvBacked: useMv
      };
    },

    async scan(user) {
      const { admin, workflowScope, workflowBinds } = scopeFor(user);
      const useMv = admin && (await hasMview('MV_MANGA_SCAN_DAILY'));
      const sql = useMv
        ? `SELECT ARCHIVE_DATE, SCAN_USER, TOTAL_PAGES FROM MV_MANGA_SCAN_DAILY WHERE ARCHIVE_DAY >= TRUNC(SYSDATE) - 90 ORDER BY ARCHIVE_DAY, SCAN_USER`
        : `SELECT TO_CHAR(TRUNC(F.CREATEDAT),'YYYY-MM-DD') AS ARCHIVE_DATE, LOWER(TRIM(SU.SHORTVALUE)) AS SCAN_USER, SUM(NVL(TO_NUMBER(REGEXP_REPLACE(PG.SHORTVALUE,'[^0-9]','')),0)) AS TOTAL_PAGES FROM DLCFILE@DOC5PROD_DB F JOIN DLCFIELD@DOC5PROD_DB PG ON PG.TO_DLCFILE=F.M_OID AND UPPER(PG.NAME)='PAGE_COUNT' LEFT JOIN DLCFIELD@DOC5PROD_DB SU ON SU.TO_DLCFILE=F.M_OID AND UPPER(SU.NAME)='SCAN_USERNAME' WHERE UPPER(F.MULTILANGLABEL) LIKE '%MANGA STORE%' AND TRUNC(F.CREATEDAT)>=TRUNC(SYSDATE)-90 AND ${workflowScope} GROUP BY TRUNC(F.CREATEDAT), LOWER(TRIM(SU.SHORTVALUE)) ORDER BY 1, 2`;
      const rows = await oracle.query(sql, useMv ? {} : workflowBinds, 5000);
      const byDate = {}, byScanUserDate = [];
      for (const r of rows) {
        const pages = Number(r.TOTAL_PAGES) || 0, date = r.ARCHIVE_DATE;
        if (!date) continue;
        byDate[date] = (byDate[date] || 0) + pages;
        byScanUserDate.push({ date, user: r.SCAN_USER || 'unassigned', pages });
      }
      return { byDate, byScanUserDate, mvBacked: useMv };
    },

    async pending(user) {
      const { workflowScope, workflowBinds, mvPendingScope, mvPendingBinds } = scopeFor(user);
      const useMv = await hasMview('MV_MANGA_PENDING_FILES');
      if (useMv) {
        const rows = await oracle.query(
          `SELECT COUNT(DISTINCT CASE WHEN PAGE_COUNT > 0 THEN M_OID END) AS PENDING_FILES,
                  NVL(SUM(PAGE_COUNT), 0) AS PENDING_PAGES,
                  COUNT(DISTINCT M_OID) AS IN_CIRCULATION_FILES
           FROM MV_MANGA_PENDING_FILES
           WHERE ${mvPendingScope}`,
          mvPendingBinds,
          1
        );
        const r = rows[0] || {};
        const pendingPages = Number(r.PENDING_PAGES) || 0;
        return {
          pendingPages,
          pendingFiles: pendingPages > 0 ? (Number(r.PENDING_FILES) || 0) : 0,
          inCirculationFiles: Number(r.IN_CIRCULATION_FILES) || 0,
          mvBacked: true
        };
      }
      const rows = await oracle.query(
        `SELECT COUNT(DISTINCT CASE WHEN NVL(TO_NUMBER(REGEXP_REPLACE(PG.SHORTVALUE,'[^0-9]','')),0)>0 THEN F.M_OID END) AS PENDING_FILES,
                SUM(NVL(TO_NUMBER(REGEXP_REPLACE(PG.SHORTVALUE,'[^0-9]','')),0)) AS PENDING_PAGES
         FROM ${PENDING_FROM}
         WHERE ${PENDING_WHERE} AND ${workflowScope}`,
        workflowBinds,
        1
      );
      const r = rows[0] || {};
      const pendingPages = Number(r.PENDING_PAGES) || 0;
      return {
        pendingPages,
        pendingFiles: pendingPages > 0 ? (Number(r.PENDING_FILES) || 0) : 0,
        inCirculationFiles: Number(r.PENDING_FILES) || 0,
        mvBacked: false
      };
    },

    async mine(user) {
      const useMvArchive = await hasMview('MV_MANGA_ARCHIVE_SUMMARY');
      const useMvPending = await hasMview('MV_MANGA_PENDING_FILES');
      const [deptRows, pendRows] = await Promise.all([
        oracle.query(
          useMvArchive
            ? `SELECT DEPARTMENT, SUM(TOTAL_FILES) AS TOTAL_FILES, SUM(TOTAL_PAGES) AS ARCHIVED_PAGES FROM MV_MANGA_ARCHIVE_SUMMARY WHERE LOWER(TRIM(USERNAME))=LOWER(TRIM(:username)) GROUP BY DEPARTMENT`
            : `SELECT M.FLD18 AS DEPARTMENT, COUNT(*) AS TOTAL_FILES, SUM(${PAGES_SQL}) AS ARCHIVED_PAGES FROM MA_STORE_SAYYAB_DB_PROD_SA_9@EASYARCPROD_DB M JOIN DOC14@EASYARCPROD_DB D ON D.DOCID=M.DOCID WHERE LOWER(TRIM(D.FLD21))=LOWER(TRIM(:username)) GROUP BY M.FLD18`,
          { username: user.username },
          200
        ),
        oracle.query(
          useMvPending
            ? `SELECT COUNT(DISTINCT CASE WHEN PAGE_COUNT > 0 THEN M_OID END) AS PENDING_FILES, NVL(SUM(PAGE_COUNT), 0) AS PENDING_PAGES FROM MV_MANGA_PENDING_FILES WHERE LOWER(TRIM(SCAN_USERNAME))=LOWER(TRIM(:username)) OR LOWER(TRIM(PENDING_WITH_USER))=LOWER(TRIM(:username))`
            : `SELECT COUNT(DISTINCT CASE WHEN NVL(TO_NUMBER(REGEXP_REPLACE(PG.SHORTVALUE,'[^0-9]','')),0)>0 THEN F.M_OID END) AS PENDING_FILES, SUM(NVL(TO_NUMBER(REGEXP_REPLACE(PG.SHORTVALUE,'[^0-9]','')),0)) AS PENDING_PAGES FROM ${PENDING_FROM} WHERE ${PENDING_WHERE} AND LOWER(TRIM(SU.SHORTVALUE))=LOWER(TRIM(:username))`,
          { username: user.username },
          1
        )
      ]);
      const p = pendRows[0] || {};
      return {
        currentUser: {
          username: user.username,
          byDept: Object.fromEntries(deptRows.map(r => [r.DEPARTMENT || 'N/A', Number(r.ARCHIVED_PAGES) || 0])),
          archivedPages: deptRows.reduce((s, r) => s + (Number(r.ARCHIVED_PAGES) || 0), 0),
          archivedFiles: deptRows.reduce((s, r) => s + (Number(r.TOTAL_FILES) || 0), 0),
          pendingPages: Number(p.PENDING_PAGES) || 0,
          pendingFiles: (Number(p.PENDING_PAGES) || 0) > 0 ? (Number(p.PENDING_FILES) || 0) : 0
        }
      };
    }
  };

  async function loadPendingUsersRaw(user, opts = {}) {
    const mine = opts.scope === 'mine';
    const { mvPendingScope, mvPendingBinds, admin } = scopeFor(user);
    const useMv = await hasMview('MV_MANGA_PENDING_FILES');
    const mineMvCond = '(LOWER(TRIM(SCAN_USERNAME))=LOWER(TRIM(:mineUser)) OR LOWER(TRIM(PENDING_WITH_USER))=LOWER(TRIM(:mineUser)))';
    const whereMv = mine ? mineMvCond : mvPendingScope;
    const sql = useMv
      ? `SELECT
           pending_user_id,
           pending_with_user,
           department_name,
           particulars_fax,
           COUNT(DISTINCT m_oid) AS pending_files_count,
           TO_CHAR(MIN(entrydate), 'DD-MON-YYYY') AS assigned_date,
           TO_CHAR(MAX(entrydate), 'DD-MON-YYYY') AS last_change_date,
           GREATEST(0, TRUNC(SYSDATE) - TRUNC(MIN(entrydate))) AS days_pending,
           SUM(page_count) AS total_pending_page_count
         FROM MV_MANGA_PENDING_FILES
         WHERE department_name IS NOT NULL
           AND ${whereMv}
         GROUP BY pending_user_id, pending_with_user, department_name, particulars_fax
         HAVING SUM(page_count) > 0
         ORDER BY department_name, pending_with_user`
      : `WITH pending_files AS (
           SELECT f.m_oid, wfs.executiveuser, wfs.entrydate
           FROM dlcfile@DOC5PROD_DB f
           JOIN dlcfileuserdata@DOC5PROD_DB ud ON ud.to_dlcfile = f.m_oid
           JOIN dlcworkflowstep@DOC5PROD_DB wfs ON wfs.id = ud.lastworkflowstepid
           WHERE f.incirculation = 1
             AND wfs.finishdate IS NULL
             AND UPPER(f.multilanglabel) LIKE '%MANGA STORE%'
         ),
         pending_with_fields AS (
           SELECT pf.m_oid, pf.executiveuser, pf.entrydate,
             MAX(CASE WHEN UPPER(TRIM(df.name)) = 'DEPARTMENT' THEN df.shortvalue END) AS document_department,
             MAX(CASE WHEN UPPER(TRIM(df.name)) = 'PAGE_COUNT' THEN df.shortvalue END) AS page_count,
             MAX(CASE WHEN UPPER(TRIM(df.name)) = 'SCAN_USERNAME' THEN df.shortvalue END) AS scan_username
           FROM pending_files pf
           LEFT JOIN dlcfield@DOC5PROD_DB df ON df.to_dlcfile = pf.m_oid AND UPPER(TRIM(df.name)) IN ('DEPARTMENT', 'PAGE_COUNT', 'SCAN_USERNAME')
           GROUP BY pf.m_oid, pf.executiveuser, pf.entrydate
         )
         SELECT
           pwf.executiveuser AS pending_user_id,
           TRIM(su.particulars_firstname || ' ' || su.particulars_lastname) AS pending_with_user,
           su.particulars_salutation AS department_name,
           su.particulars_fax,
           COUNT(DISTINCT pwf.m_oid) AS pending_files_count,
           TO_CHAR(MIN(pwf.entrydate), 'DD-MON-YYYY') AS assigned_date,
           TO_CHAR(MAX(pwf.entrydate), 'DD-MON-YYYY') AS last_change_date,
           GREATEST(0, TRUNC(SYSDATE) - TRUNC(MIN(pwf.entrydate))) AS days_pending,
           SUM(CASE WHEN REGEXP_LIKE(TRIM(pwf.page_count), '^[0-9]+$') THEN TO_NUMBER(TRIM(pwf.page_count)) ELSE 0 END) AS total_pending_page_count
         FROM pending_with_fields pwf
         JOIN systemuser@DOC5PROD_DB su ON su.m_oid = pwf.executiveuser
         WHERE su.particulars_salutation IS NOT NULL
         ${mine ? 'AND (LOWER(TRIM(pwf.scan_username))=LOWER(TRIM(:mineUser)) OR LOWER(TRIM(su.particulars_firstname||\' \'||su.particulars_lastname))=LOWER(TRIM(:mineUser)))' : (admin ? '' : 'AND (:department IS NOT NULL AND (UPPER(TRIM(su.particulars_salutation))=UPPER(TRIM(:department)) OR UPPER(TRIM(pwf.document_department))=UPPER(TRIM(:department))))')}
         GROUP BY pwf.executiveuser, su.particulars_firstname, su.particulars_lastname, su.particulars_fax, su.particulars_salutation
         HAVING SUM(CASE WHEN REGEXP_LIKE(TRIM(pwf.page_count), '^[0-9]+$') THEN TO_NUMBER(TRIM(pwf.page_count)) ELSE 0 END) > 0
         ORDER BY department_name, pending_with_user`;
    const binds = mine ? { mineUser: user.username } : (useMv ? mvPendingBinds : (admin ? {} : { department: user.department || null }));
    const rows = await oracle.query(sql, binds, 2000);
    const mapped = rows.map(r => ({
      pendingUserId: r.PENDING_USER_ID,
      pendingWithUser: String(r.PENDING_WITH_USER || 'Unassigned').trim() || 'Unassigned',
      departmentName: r.DEPARTMENT_NAME || 'N/A',
      location: r.PARTICULARS_FAX || '—',
      pendingFilesCount: Number(r.PENDING_FILES_COUNT) || 0,
      assignedDate: r.ASSIGNED_DATE || '—',
      lastChangeDate: r.LAST_CHANGE_DATE || '—',
      daysPending: Number(r.DAYS_PENDING) || 0,
      totalPendingPageCount: Number(r.TOTAL_PENDING_PAGE_COUNT) || 0
    }));
    return {
      rows: mapped,
      totalUsers: mapped.length,
      totalFiles: mapped.reduce((s, r) => s + r.pendingFilesCount, 0),
      totalPages: mapped.reduce((s, r) => s + r.totalPendingPageCount, 0),
      scope: mine ? 'mine' : 'all',
      mvBacked: useMv,
      generatedAt: new Date().toISOString()
    };
  }

  async function loadPendingFilesRaw(user, opts = {}) {
    const mine = opts.scope === 'mine';
    const includeZero = !!opts.includeZero;
    const { mvPendingScope, mvPendingBinds, admin } = scopeFor(user);
    const useMv = await hasMview('MV_MANGA_PENDING_FILES');
    const mineMvCond = '(LOWER(TRIM(SCAN_USERNAME))=LOWER(TRIM(:mineUser)) OR LOWER(TRIM(PENDING_WITH_USER))=LOWER(TRIM(:mineUser)))';
    const whereMv = mine ? mineMvCond : mvPendingScope;
    const sql = useMv
      ? `SELECT
           m_oid,
           NVL(subject_name, NVL(title, multilanglabel)) AS file_name,
           title,
           multilanglabel,
           folder_name,
           document_department,
           department_name,
           pending_user_id,
           pending_with_user,
           particulars_fax,
           scan_username,
           reference_no,
           TO_CHAR(entrydate, 'DD-MON-YYYY') AS assigned_date,
           TO_CHAR(entrydate, 'DD-MON-YYYY HH24:MI') AS assigned_datetime,
           TO_CHAR(entrydate, 'YYYY-MM-DD') AS assigned_iso,
           GREATEST(0, TRUNC(SYSDATE) - TRUNC(entrydate)) AS days_pending,
           page_count,
           is_manga_prefix
         FROM MV_MANGA_PENDING_FILES
         WHERE ${whereMv}
         ORDER BY page_count DESC, entrydate ASC`
      : `WITH pending_files AS (
           SELECT f.m_oid, f.title, f.multilanglabel, wfs.executiveuser, wfs.entrydate
           FROM dlcfile@DOC5PROD_DB f
           JOIN dlcfileuserdata@DOC5PROD_DB ud ON ud.to_dlcfile = f.m_oid
           JOIN dlcworkflowstep@DOC5PROD_DB wfs ON wfs.id = ud.lastworkflowstepid
           WHERE f.incirculation = 1
             AND wfs.finishdate IS NULL
             AND UPPER(f.multilanglabel) LIKE '%MANGA STORE%'
         ),
         pending_with_fields AS (
           SELECT pf.m_oid, pf.title, pf.multilanglabel, pf.executiveuser, pf.entrydate,
             MAX(CASE WHEN UPPER(TRIM(df.name)) = 'DEPARTMENT' THEN df.shortvalue END) AS document_department,
             MAX(CASE WHEN UPPER(TRIM(df.name)) = 'PAGE_COUNT' THEN df.shortvalue END) AS page_count_raw,
             MAX(CASE WHEN UPPER(TRIM(df.name)) IN ('FOLDER', 'DAAK_FOLDER') THEN df.shortvalue END) AS folder_name,
             MAX(CASE WHEN UPPER(TRIM(df.name)) = 'SUBJECT' THEN df.shortvalue END) AS subject_name,
             MAX(CASE WHEN UPPER(TRIM(df.name)) = 'SCAN_USERNAME' THEN df.shortvalue END) AS scan_username,
             MAX(CASE WHEN UPPER(TRIM(df.name)) = 'REFERENCE' THEN df.shortvalue END) AS reference_no
           FROM pending_files pf
           LEFT JOIN dlcfield@DOC5PROD_DB df
             ON df.to_dlcfile = pf.m_oid
            AND UPPER(TRIM(df.name)) IN ('DEPARTMENT', 'PAGE_COUNT', 'FOLDER', 'DAAK_FOLDER', 'SUBJECT', 'SCAN_USERNAME', 'REFERENCE')
           GROUP BY pf.m_oid, pf.title, pf.multilanglabel, pf.executiveuser, pf.entrydate
         )
         SELECT
           pwf.m_oid,
           NVL(pwf.subject_name, NVL(pwf.title, pwf.multilanglabel)) AS file_name,
           pwf.title,
           pwf.multilanglabel,
           pwf.folder_name,
           pwf.document_department,
           su.particulars_salutation AS department_name,
           pwf.executiveuser AS pending_user_id,
           TRIM(su.particulars_firstname || ' ' || su.particulars_lastname) AS pending_with_user,
           su.particulars_fax,
           pwf.scan_username,
           pwf.reference_no,
           TO_CHAR(pwf.entrydate, 'DD-MON-YYYY') AS assigned_date,
           TO_CHAR(pwf.entrydate, 'DD-MON-YYYY HH24:MI') AS assigned_datetime,
           TO_CHAR(pwf.entrydate, 'YYYY-MM-DD') AS assigned_iso,
           GREATEST(0, TRUNC(SYSDATE) - TRUNC(pwf.entrydate)) AS days_pending,
           CASE WHEN REGEXP_LIKE(TRIM(pwf.page_count_raw), '^[0-9]+$') THEN TO_NUMBER(TRIM(pwf.page_count_raw)) ELSE 0 END AS page_count,
           CASE WHEN UPPER(pwf.multilanglabel) LIKE 'MANGA STORE%' THEN 1 ELSE 0 END AS is_manga_prefix
         FROM pending_with_fields pwf
         LEFT JOIN systemuser@DOC5PROD_DB su ON su.m_oid = pwf.executiveuser
         ${mine ? 'WHERE (LOWER(TRIM(pwf.scan_username))=LOWER(TRIM(:mineUser)) OR LOWER(TRIM(su.particulars_firstname||\' \'||su.particulars_lastname))=LOWER(TRIM(:mineUser)))' : (admin ? '' : 'WHERE (:department IS NOT NULL AND (UPPER(TRIM(su.particulars_salutation))=UPPER(TRIM(:department)) OR UPPER(TRIM(pwf.document_department))=UPPER(TRIM(:department))))')}
         ORDER BY page_count DESC, pwf.entrydate ASC`;
    const binds = mine ? { mineUser: user.username } : (useMv ? mvPendingBinds : (admin ? {} : { department: user.department || null }));
    const rows = await oracle.query(sql, binds, 2000);
    const allMapped = rows.map(r => ({
      mOid: r.M_OID,
      fileName: r.FILE_NAME || r.TITLE || r.MULTILANGLABEL || `File #${r.M_OID}`,
      title: r.TITLE || '',
      folderName: r.FOLDER_NAME || '—',
      documentDepartment: r.DOCUMENT_DEPARTMENT || r.DEPARTMENT_NAME || '—',
      departmentName: r.DEPARTMENT_NAME || r.DOCUMENT_DEPARTMENT || '—',
      pendingUserId: r.PENDING_USER_ID,
      pendingWithUser: String(r.PENDING_WITH_USER || 'Unassigned').trim() || 'Unassigned',
      location: r.PARTICULARS_FAX || '—',
      scanUsername: r.SCAN_USERNAME || '',
      referenceNo: r.REFERENCE_NO || '',
      assignedDate: r.ASSIGNED_DATE || '—',
      assignedDatetime: r.ASSIGNED_DATETIME || r.ASSIGNED_DATE || '—',
      assignedIso: r.ASSIGNED_ISO || '',
      daysPending: Number(r.DAYS_PENDING) || 0,
      pageCount: Number(r.PAGE_COUNT) || 0,
      isMangaPrefix: Number(r.IS_MANGA_PREFIX) === 1
    }));
    const withPages = allMapped.filter(r => r.pageCount > 0);
    const files = includeZero ? allMapped : withPages;
    return {
      files,
      totalFiles: files.length,
      withPagesCount: withPages.length,
      inCirculationTotal: allMapped.length,
      totalPages: files.reduce((s, r) => s + r.pageCount, 0),
      scope: mine ? 'mine' : 'all',
      mvBacked: useMv,
      generatedAt: new Date().toISOString()
    };
  }

  async function loadArchiveBreakdownRaw(user, opts = {}) {
    const mine = opts.scope === 'mine';
    const { mvScope, scope, scopeBinds } = scopeFor(user);
    const useMv = await hasMview('MV_MANGA_ARCHIVE_FOLDERS');
    const sql = useMv
      ? `SELECT DEPARTMENT, FOLDER, USERNAME, TOTAL_FILES, TOTAL_PAGES, TO_CHAR(FIRST_DATE,'DD-MON-YYYY') AS FIRST_DATE, TO_CHAR(LAST_DATE,'DD-MON-YYYY') AS LAST_DATE FROM MV_MANGA_ARCHIVE_FOLDERS WHERE ${mine ? 'LOWER(TRIM(USERNAME))=LOWER(TRIM(:mineUser))' : mvScope}`
      : `SELECT M.FLD18 AS DEPARTMENT, M.FLD17 AS FOLDER, D.FLD21 AS USERNAME, COUNT(*) AS TOTAL_FILES, SUM(${PAGES_SQL}) AS TOTAL_PAGES, TO_CHAR(MIN(M.FLD5),'DD-MON-YYYY') AS FIRST_DATE, TO_CHAR(MAX(M.FLD5),'DD-MON-YYYY') AS LAST_DATE FROM ${ARCHIVE_FROM} WHERE ${mine ? 'LOWER(TRIM(D.FLD21))=LOWER(TRIM(:mineUser))' : scope} GROUP BY M.FLD18, M.FLD17, D.FLD21`;
    const binds = mine ? { mineUser: user.username } : scopeBinds;
    const rows = await oracle.query(sql, binds, 20000);
    const deptMap = new Map(), folderMap = new Map(), userMap = new Map();
    let totalPages = 0, totalFiles = 0;

    for (const r of rows) {
      const dept = r.DEPARTMENT || 'N/A';
      const folder = r.FOLDER || 'Unassigned Folder';
      const uname = r.USERNAME ? String(r.USERNAME).trim() : 'Unassigned';
      const pages = Number(r.TOTAL_PAGES) || 0;
      const files = Number(r.TOTAL_FILES) || 0;
      totalPages += pages;
      totalFiles += files;

      const d = deptMap.get(dept) || { department: dept, pages: 0, files: 0, folders: new Set() };
      d.pages += pages; d.files += files; if (r.FOLDER) d.folders.add(r.FOLDER);
      deptMap.set(dept, d);

      const fKey = `${dept}|||${folder}`;
      const f = folderMap.get(fKey) || { department: dept, folder, pages: 0, files: 0, firstDate: r.FIRST_DATE || '—', lastDate: r.LAST_DATE || '—' };
      f.pages += pages; f.files += files;
      folderMap.set(fKey, f);

      const u = userMap.get(uname) || { username: uname, departments: new Set(), pages: 0, files: 0 };
      u.pages += pages; u.files += files; if (r.DEPARTMENT) u.departments.add(r.DEPARTMENT);
      userMap.set(uname, u);
    }

    const byDepartment = [...deptMap.values()].map(d => ({ department: d.department, pages: d.pages, files: d.files, folderCount: d.folders.size })).sort((a, b) => b.pages - a.pages);
    const byFolder = [...folderMap.values()].sort((a, b) => b.pages - a.pages).slice(0, 300);
    const byUser = [...userMap.values()].map(u => ({ username: u.username, department: [...u.departments].join(', ') || '—', pages: u.pages, files: u.files })).sort((a, b) => b.pages - a.pages);

    return {
      totalPages,
      totalFiles,
      departmentCount: byDepartment.length,
      folderCount: folderMap.size,
      userCount: byUser.length,
      byDepartment,
      byFolder,
      byUser,
      scope: mine ? 'mine' : 'all',
      username: mine ? user.username : null,
      mvBacked: useMv,
      generatedAt: new Date().toISOString()
    };
  }

  function pendingUsers(user, opts = {}) {
    const mine = opts.scope === 'mine';
    const scopeId = mine ? `mine|${lower(user.username)}` : (isAdmin(user) ? 'admin' : [user.role, user.username, user.department].map(lower).join('|'));
    const key = 'pending-users:v2|' + scopeId;
    const persistKey = mine ? null : ('pending-users:v1:' + (isAdmin(user) ? 'admin' : [user.role, user.department].map(lower).join('|')));
    return swr(key, PART_TTL_MS, () => loadPendingUsersRaw(user, opts), persistKey).then(v => flag(key, v));
  }

  function pendingFiles(user, opts = {}) {
    const mine = opts.scope === 'mine';
    const inc = opts.includeZero ? 'inc0' : 'pg';
    const scopeId = (mine ? `mine|${lower(user.username)}` : (isAdmin(user) ? 'admin' : [user.role, user.username, user.department].map(lower).join('|'))) + '|' + inc;
    const key = 'pending-files:v2|' + scopeId;
    const persistKey = (!mine && !opts.includeZero) ? ('pending-files:v2:' + (isAdmin(user) ? 'admin' : [user.role, user.department].map(lower).join('|'))) : null;
    return swr(key, PART_TTL_MS, () => loadPendingFilesRaw(user, opts), persistKey).then(v => flag(key, v));
  }

  function archiveBreakdown(user, opts = {}) {
    const mine = opts.scope === 'mine';
    const scopeId = mine ? `mine|${lower(user.username)}` : (isAdmin(user) ? 'admin' : [user.role, user.username, user.department].map(lower).join('|'));
    const key = 'archive-breakdown:v2|' + scopeId;
    const persistKey = mine ? null : ('archive-breakdown:v1:' + (isAdmin(user) ? 'admin' : [user.role, user.department].map(lower).join('|')));
    return swr(key, PART_TTL_MS, () => loadArchiveBreakdownRaw(user, opts), persistKey).then(v => flag(key, v));
  }

  function summaryPart(user, part) {
    if (!loaders[part]) return Promise.reject(new Error('Unknown summary part: ' + part));
    const key = partKey(user, part);
    return swr(key, PART_TTL_MS, () => loaders[part](user), key);
  }

  async function summaryPartResponse(user, part) {
    const key = partKey(user, part);
    const value = await summaryPart(user, part);
    return { ...flag(key, value), part };
  }

  const EMPTY = { archivedPages: 0, pendingPages: 0, archivedFiles: 0, pendingFiles: 0, inCirculationFiles: 0, totalRecords: 0, byDept: {}, byUser: {}, userDepartments: {}, byDate: {}, byScanUserDate: [], departments: [], locations: [] };

  async function assemble(user, dashboardOnly) {
    const names = dashboardOnly ? ['archive', 'scan', 'pending'] : ['archive', 'scan', 'pending', 'mine'];
    const results = await Promise.allSettled(names.map(n => summaryPart(user, n)));
    if (results.every(r => r.status === 'rejected')) throw results[0].reason;
    const merged = { ...EMPTY, currentUser: { username: user.username, byDept: {}, archivedPages: 0, archivedFiles: 0, pendingPages: 0, pendingFiles: 0 } };
    const failed = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') Object.assign(merged, r.value);
      else failed.push(names[i] + ': ' + r.reason.message);
    });
    const refreshing = names.some(n => wasStale(partKey(user, n)));
    return {
      ...merged,
      snapshot: null,
      source: 'Oracle live data',
      accessRole: user.role,
      userDepartment: user.department,
      userSubDepartment: user.subDepartment,
      dashboardOnly,
      ...(refreshing ? { refreshing: true } : {}),
      ...(failed.length ? { partial: true, note: failed.join(' | ') } : {})
    };
  }

  async function cachedLiveSummary(user, dashboardOnly = false) {
    const persistKey = summaryPersistKey(user, dashboardOnly);
    try {
      const value = await assemble(user, dashboardOnly);
      if (!value.partial) persist(persistKey, value);
      return value;
    } catch (error) {
      const saved = liveCacheGet(persistKey);
      if (saved) { log.warn('[cache] showing the saved summary - ' + error.message); return staleResult(saved.value, saved.savedAt); }
      return { ...EMPTY, currentUser: { username: user.username, byDept: {}, archivedPages: 0, archivedFiles: 0, pendingPages: 0, pendingFiles: 0 }, stale: true, source: 'Oracle unavailable', note: error.message };
    }
  }

  // Pre-load everything a user will open first, without blocking the login response.
  function warmUser(user, extra = []) {
    if (!oracle.enabled()) return Promise.resolve();
    const jobs = [
      ...SUMMARY_PARTS.map(p => () => summaryPart(user, p)),
      () => pendingUsers(user),
      () => pendingFiles(user),
      () => archiveBreakdown(user),
      ...extra
    ];
    return Promise.allSettled(jobs.map(j => j())).then(rs => {
      const bad = rs.filter(r => r.status === 'rejected');
      if (bad.length) log.warn('[warm] ' + bad.length + ' preload job(s) failed: ' + bad[0].reason.message);
    });
  }

  // ---------- 5-minute Cron Job (materialized view & cache refresher) ----------
  const cronState = {
    intervalMs: CRON_INTERVAL_MS,
    running: false,
    runCount: 0,
    lastRunAt: null,
    nextRunAt: null,
    lastDurationMs: null,
    lastStatus: 'idle',
    lastError: null
  };
  let cronTimer = null;
  let cronExtraTasks = [];

  async function runCronNow({ refreshOracleMviews = false } = {}) {
    if (!oracle.enabled()) {
      cronState.lastStatus = 'skipped (oracle disabled)';
      return cronStatus();
    }
    if (cronState.running) return cronStatus();
    cronState.running = true;
    const t0 = Date.now();
    try {
      if (refreshOracleMviews) {
        try {
          await oracle.execute('BEGIN REFRESH_MANGA_MVS; END;');
        } catch (err) {
          log.warn('[cron] Oracle MV manual refresh warning: ' + err.message);
        }
      }
      await detectMviews(true);
      // Refresh sequentially (1 Oracle connection at a time) so the 5-min cron NEVER saturates the pool or disconnects users.
      const systemAdmin = { username: 'admin', role: 'Admin', department: '', subDepartment: '' };
      const tasks = [
        () => cachedLiveSummary(systemAdmin, false),
        () => pendingUsers(systemAdmin),
        () => pendingFiles(systemAdmin),
        () => archiveBreakdown(systemAdmin),
        ...cronExtraTasks
      ];
      markAllStale();
      for (const task of tasks) {
        try { await Promise.resolve().then(task); }
        catch (e) { log.warn('[cron] task warning: ' + (e && e.message ? e.message : e)); }
      }
      cronState.runCount += 1;
      cronState.lastRunAt = new Date().toISOString();
      cronState.lastDurationMs = Date.now() - t0;
      cronState.lastStatus = 'ok';
      cronState.lastError = null;
      log.log(`[cron] 5-min materialized cache refresh #${cronState.runCount} finished in ${cronState.lastDurationMs}ms`);
    } catch (err) {
      cronState.lastRunAt = new Date().toISOString();
      cronState.lastDurationMs = Date.now() - t0;
      cronState.lastStatus = 'error';
      cronState.lastError = err.message;
      log.warn('[cron] refresh failed: ' + err.message);
    } finally {
      cronState.running = false;
      cronState.nextRunAt = new Date(Date.now() + CRON_INTERVAL_MS).toISOString();
    }
    return cronStatus();
  }

  function startCron(extraTasks = []) {
    cronExtraTasks = extraTasks;
    if (cronTimer) return;
    cronState.nextRunAt = new Date(Date.now() + CRON_INTERVAL_MS).toISOString();
    const bootTimer = setTimeout(() => { runCronNow().catch(() => {}); }, 800);
    if (bootTimer.unref) bootTimer.unref();
    cronTimer = setInterval(() => { runCronNow().catch(() => {}); }, CRON_INTERVAL_MS);
    if (cronTimer.unref) cronTimer.unref();
  }

  function stopCron() {
    clearInterval(timer);
    if (cronTimer) { clearInterval(cronTimer); cronTimer = null; }
  }

  function cronStatus() {
    return {
      ...cronState,
      intervalMinutes: Math.round(CRON_INTERVAL_MS / 60000),
      mviewsActive: REQUIRED_MVS.every(name => mvState.available.has(name)),
      mviewsCount: mvState.available.size,
      mviews: mvState.mviews || [],
      oracleJob: mvState.job || null
    };
  }

  return {
    swr,
    flag,
    has,
    hasMview,
    detectMviews,
    invalidate,
    wasStale,
    summaryPart,
    summaryPartResponse,
    pendingUsers,
    pendingFiles,
    archiveBreakdown,
    cachedLiveSummary,
    warmUser,
    startCron,
    stopCron,
    runCronNow,
    cronStatus,
    SUMMARY_PARTS,
    stop: stopCron,
    _store: store
  };
}

module.exports = { createSummaryService, SUMMARY_PARTS };
