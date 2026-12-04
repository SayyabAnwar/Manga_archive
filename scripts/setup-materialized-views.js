'use strict';
const oracle = require('../oracle');

const MV_DEFS = [
  {
    name: 'MV_MANGA_ARCHIVE_SUMMARY',
    sql: `CREATE MATERIALIZED VIEW MV_MANGA_ARCHIVE_SUMMARY
BUILD IMMEDIATE
REFRESH COMPLETE ON DEMAND
AS
SELECT
  M.FLD18 AS DEPARTMENT,
  D.FLD21 AS USERNAME,
  D.FLD12 AS LOCATION,
  COUNT(*) AS TOTAL_FILES,
  SUM(CASE WHEN REGEXP_LIKE(TRIM(M.FLD6), '^[0-9]+$') THEN TO_NUMBER(TRIM(M.FLD6)) ELSE 0 END) AS TOTAL_PAGES
FROM MA_STORE_SAYYAB_DB_PROD_SA_9@EASYARCPROD_DB M
LEFT JOIN DOC14@EASYARCPROD_DB D ON D.DOCID = M.DOCID
GROUP BY M.FLD18, D.FLD21, D.FLD12`,
    indexes: [
      'CREATE INDEX IDX_MV_MANGA_SUM_DEPT ON MV_MANGA_ARCHIVE_SUMMARY (DEPARTMENT)',
      'CREATE INDEX IDX_MV_MANGA_SUM_USER ON MV_MANGA_ARCHIVE_SUMMARY (USERNAME)'
    ]
  },
  {
    name: 'MV_MANGA_ARCHIVE_FOLDERS',
    sql: `CREATE MATERIALIZED VIEW MV_MANGA_ARCHIVE_FOLDERS
BUILD IMMEDIATE
REFRESH COMPLETE ON DEMAND
AS
SELECT
  M.FLD18 AS DEPARTMENT,
  M.FLD17 AS FOLDER,
  D.FLD21 AS USERNAME,
  COUNT(*) AS TOTAL_FILES,
  SUM(CASE WHEN REGEXP_LIKE(TRIM(M.FLD6), '^[0-9]+$') THEN TO_NUMBER(TRIM(M.FLD6)) ELSE 0 END) AS TOTAL_PAGES,
  MIN(M.FLD5) AS FIRST_DATE,
  MAX(M.FLD5) AS LAST_DATE
FROM MA_STORE_SAYYAB_DB_PROD_SA_9@EASYARCPROD_DB M
LEFT JOIN DOC14@EASYARCPROD_DB D ON D.DOCID = M.DOCID
GROUP BY M.FLD18, M.FLD17, D.FLD21`,
    indexes: [
      'CREATE INDEX IDX_MV_MANGA_FLD_DEPT ON MV_MANGA_ARCHIVE_FOLDERS (DEPARTMENT)',
      'CREATE INDEX IDX_MV_MANGA_FLD_PAGES ON MV_MANGA_ARCHIVE_FOLDERS (TOTAL_PAGES DESC)'
    ]
  },
  {
    name: 'MV_MANGA_ARCHIVE_RECORDS',
    sql: `CREATE MATERIALIZED VIEW MV_MANGA_ARCHIVE_RECORDS
BUILD IMMEDIATE
REFRESH COMPLETE ON DEMAND
AS
SELECT
  M.DOCID,
  M.FLD18,
  M.FLD16,
  M.FLD5,
  M.FLD14,
  M.FLD17,
  M.FLD15,
  M.FLD6,
  M.FLD10,
  M.FLD4,
  M.FLD9,
  M.FLD1,
  D.FLD15 AS D_FLD15,
  D.FLD21 AS D_FLD21,
  D.FLD12 AS D_FLD12
FROM MA_STORE_SAYYAB_DB_PROD_SA_9@EASYARCPROD_DB M
LEFT JOIN DOC14@EASYARCPROD_DB D ON M.DOCID = D.DOCID`,
    indexes: [
      'CREATE INDEX IDX_MV_MANGA_REC_DOCID ON MV_MANGA_ARCHIVE_RECORDS (DOCID DESC)',
      'CREATE INDEX IDX_MV_MANGA_REC_DEPT ON MV_MANGA_ARCHIVE_RECORDS (FLD18, DOCID DESC)',
      'CREATE INDEX IDX_MV_MANGA_REC_USER ON MV_MANGA_ARCHIVE_RECORDS (D_FLD21)',
      'CREATE INDEX IDX_MV_MANGA_REC_DATE ON MV_MANGA_ARCHIVE_RECORDS (FLD5)'
    ]
  },
  {
    name: 'MV_MANGA_SCAN_DAILY',
    sql: `CREATE MATERIALIZED VIEW MV_MANGA_SCAN_DAILY
BUILD IMMEDIATE
REFRESH COMPLETE ON DEMAND
AS
SELECT
  TRUNC(F.CREATEDAT) AS ARCHIVE_DAY,
  TO_CHAR(TRUNC(F.CREATEDAT), 'YYYY-MM-DD') AS ARCHIVE_DATE,
  LOWER(TRIM(SU.SHORTVALUE)) AS SCAN_USER,
  SUM(NVL(TO_NUMBER(REGEXP_REPLACE(PG.SHORTVALUE, '[^0-9]', '')), 0)) AS TOTAL_PAGES
FROM DLCFILE@DOC5PROD_DB F
JOIN DLCFIELD@DOC5PROD_DB PG ON PG.TO_DLCFILE = F.M_OID AND UPPER(PG.NAME) = 'PAGE_COUNT'
LEFT JOIN DLCFIELD@DOC5PROD_DB SU ON SU.TO_DLCFILE = F.M_OID AND UPPER(SU.NAME) = 'SCAN_USERNAME'
WHERE UPPER(F.MULTILANGLABEL) LIKE '%MANGA STORE%'
  AND TRUNC(F.CREATEDAT) >= TRUNC(SYSDATE) - 180
GROUP BY TRUNC(F.CREATEDAT), LOWER(TRIM(SU.SHORTVALUE))`,
    indexes: [
      'CREATE INDEX IDX_MV_MANGA_SCAN_DAY ON MV_MANGA_SCAN_DAILY (ARCHIVE_DAY)'
    ]
  },
  {
    name: 'MV_MANGA_PENDING_FILES',
    sql: `CREATE MATERIALIZED VIEW MV_MANGA_PENDING_FILES
BUILD IMMEDIATE
REFRESH COMPLETE ON DEMAND
AS
WITH pending_files AS (
  SELECT
    f.m_oid,
    f.title,
    f.multilanglabel,
    wfs.executiveuser,
    wfs.entrydate
  FROM dlcfile@DOC5PROD_DB f
  JOIN dlcfileuserdata@DOC5PROD_DB ud ON ud.to_dlcfile = f.m_oid
  JOIN dlcworkflowstep@DOC5PROD_DB wfs ON wfs.id = ud.lastworkflowstepid
  WHERE f.incirculation = 1
    AND wfs.finishdate IS NULL
    AND UPPER(f.multilanglabel) LIKE '%MANGA STORE%'
),
pending_with_fields AS (
  SELECT
    pf.m_oid,
    pf.title,
    pf.multilanglabel,
    pf.executiveuser,
    pf.entrydate,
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
  pwf.title,
  pwf.multilanglabel,
  pwf.executiveuser AS pending_user_id,
  TRIM(su.particulars_firstname || ' ' || su.particulars_lastname) AS pending_with_user,
  su.particulars_salutation AS department_name,
  su.particulars_fax,
  pwf.document_department,
  pwf.folder_name,
  pwf.subject_name,
  pwf.scan_username,
  pwf.reference_no,
  pwf.entrydate,
  CASE WHEN REGEXP_LIKE(TRIM(pwf.page_count_raw), '^[0-9]+$') THEN TO_NUMBER(TRIM(pwf.page_count_raw)) ELSE 0 END AS page_count,
  CASE WHEN UPPER(pwf.multilanglabel) LIKE 'MANGA STORE%' THEN 1 ELSE 0 END AS is_manga_prefix
FROM pending_with_fields pwf
LEFT JOIN systemuser@DOC5PROD_DB su ON su.m_oid = pwf.executiveuser`,
    indexes: [
      'CREATE INDEX IDX_MV_MANGA_PEND_USER ON MV_MANGA_PENDING_FILES (pending_user_id, department_name)'
    ]
  }
];

async function setup() {
  if (!oracle.enabled()) throw new Error('ORACLE_ENABLED is not true in .env');
  const existingRows = await oracle.query('SELECT MVIEW_NAME FROM USER_MVIEWS', {}, 100);
  const existing = new Set(existingRows.map(r => String(r.MVIEW_NAME || '').toUpperCase()));

  for (const mv of MV_DEFS) {
    if (existing.has(mv.name)) {
      console.log(`[mv] ${mv.name} already exists - refreshing...`);
      await oracle.execute(`BEGIN DBMS_MVIEW.REFRESH('${mv.name}', 'C', atomic_refresh => TRUE); END;`);
    } else {
      console.log(`[mv] Creating ${mv.name}...`);
      const t0 = Date.now();
      await oracle.execute(mv.sql);
      console.log(`[mv] Created ${mv.name} in ${Date.now() - t0}ms`);
    }
    for (const idxSql of mv.indexes) {
      try {
        await oracle.execute(idxSql);
      } catch (err) {
        if (!/ORA-00955|ORA-01408/.test(err.message)) throw err;
      }
    }
  }

  console.log('[mv] Creating REFRESH_MANGA_MVS procedure...');
  await oracle.execute(`CREATE OR REPLACE PROCEDURE REFRESH_MANGA_MVS AS
BEGIN
  DBMS_MVIEW.REFRESH(
    list => 'MV_MANGA_PENDING_FILES,MV_MANGA_SCAN_DAILY,MV_MANGA_ARCHIVE_SUMMARY,MV_MANGA_ARCHIVE_FOLDERS,MV_MANGA_ARCHIVE_RECORDS',
    method => 'C',
    atomic_refresh => TRUE
  );
END;`);

  console.log('[cron] Ensuring MANGA_MV_REFRESH_JOB (every 5 minutes)...');
  const jobs = await oracle.query(`SELECT JOB_NAME, STATE FROM USER_SCHEDULER_JOBS WHERE JOB_NAME = 'MANGA_MV_REFRESH_JOB'`, {}, 1);
  if (jobs.length) {
    await oracle.execute(`BEGIN DBMS_SCHEDULER.SET_ATTRIBUTE('MANGA_MV_REFRESH_JOB', 'REPEAT_INTERVAL', 'FREQ=MINUTELY; INTERVAL=5'); DBMS_SCHEDULER.ENABLE('MANGA_MV_REFRESH_JOB'); END;`);
  } else {
    await oracle.execute(`BEGIN
  DBMS_SCHEDULER.CREATE_JOB (
    job_name        => 'MANGA_MV_REFRESH_JOB',
    job_type        => 'STORED_PROCEDURE',
    job_action      => 'REFRESH_MANGA_MVS',
    start_date      => SYSTIMESTAMP,
    repeat_interval => 'FREQ=MINUTELY; INTERVAL=5',
    enabled         => TRUE,
    comments        => 'Refresh Manga Archive materialized views every 5 minutes'
  );
END;`);
  }

  const verifyMvs = await oracle.query(`SELECT MVIEW_NAME, LAST_REFRESH_DATE, STALENESS FROM USER_MVIEWS WHERE MVIEW_NAME LIKE 'MV_MANGA_%' ORDER BY MVIEW_NAME`, {}, 20);
  const verifyJobs = await oracle.query(`SELECT JOB_NAME, STATE, REPEAT_INTERVAL, NEXT_RUN_DATE FROM USER_SCHEDULER_JOBS WHERE JOB_NAME = 'MANGA_MV_REFRESH_JOB'`, {}, 5);
  console.log('[done] Materialized views:', verifyMvs);
  console.log('[done] Scheduler job:', verifyJobs);
}

if (require.main === module) {
  setup().catch(e => { console.error('[setup failed]', e); process.exitCode = 1; }).finally(() => oracle.close());
}

module.exports = { setup, MV_DEFS };
