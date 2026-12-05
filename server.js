'use strict';

const http = require('node:http');
const https = require('node:https');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const oracle = require('./oracle');
const { createLoginAudit } = require('./login-audit');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'store.json');
const PORT = Number(process.env.PORT || 3001);
const HTTPS_ENABLED = /^(true|1|yes)$/i.test(process.env.HTTPS_ENABLED || '');
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);
const APP_HOSTNAME = String(process.env.APP_HOSTNAME || 'manga-archive.sngpl.com.pk').trim();
const SSL_PFX_PATH = process.env.SSL_PFX_PATH || path.join(ROOT, 'certs', 'manga-archive.pfx');
const SSL_PFX_PASSPHRASE = process.env.SSL_PFX_PASSPHRASE || 'MangaArchiveSSL2026';
const SSL_CERT_PATH = process.env.SSL_CERT_PATH || '';
const SSL_KEY_PATH = process.env.SSL_KEY_PATH || '';
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;
const sessions = new Map();
(() => {
  try {
    const saved = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8')) || {};
    const now = Date.now();
    for (const [k, v] of Object.entries(saved)) {
      if (v && v.userId && now - (v.createdAt || 0) < SESSION_MAX_AGE_MS) sessions.set(k, v);
    }
  } catch {}
})();
let saveSessionsTimer = null;
function persistSessionsSoon() {
  clearTimeout(saveSessionsTimer);
  saveSessionsTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const now = Date.now();
      const out = {};
      for (const [k, v] of sessions.entries()) {
        if (v && now - (v.createdAt || 0) < SESSION_MAX_AGE_MS) out[k] = v;
        else sessions.delete(k);
      }
      const tmp = SESSIONS_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(out));
      fs.renameSync(tmp, SESSIONS_FILE);
    } catch {}
  }, 300);
  if (saveSessionsTimer.unref) saveSessionsTimer.unref();
}
const _origSet = sessions.set.bind(sessions);
const _origDel = sessions.delete.bind(sessions);
sessions.set = (k, v) => { const r = _origSet(k, v); persistSessionsSoon(); return r; };
sessions.delete = k => { const r = _origDel(k); if (r) persistSessionsSoon(); return r; };
const loginAudit = createLoginAudit({ dataDir: DATA_DIR, sessions, oracle });
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg' };

// ---------------------------------------------------------------------------
// Offline copy of the last successful Oracle results, so the app keeps working
// on any network (Wi-Fi, hotspot, no VPN) instead of showing an error page.
// ---------------------------------------------------------------------------
const LIVE_CACHE_FILE = path.join(DATA_DIR, 'live-cache.json');
const LIVE_CACHE_MAX_KEYS = 40;
let liveCacheStore = (() => { try { return JSON.parse(fs.readFileSync(LIVE_CACHE_FILE, 'utf8')) || {}; } catch { return {}; } })();
let liveCacheTimer = null;
function saveLiveCacheSoon() {
  clearTimeout(liveCacheTimer);
  liveCacheTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const keys = Object.keys(liveCacheStore);
      if (keys.length > LIVE_CACHE_MAX_KEYS) {
        keys.sort((a, b) => String(liveCacheStore[a].savedAt).localeCompare(String(liveCacheStore[b].savedAt)));
        for (const key of keys.slice(0, keys.length - LIVE_CACHE_MAX_KEYS)) delete liveCacheStore[key];
      }
      const tmp = LIVE_CACHE_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(liveCacheStore));
      fs.renameSync(tmp, LIVE_CACHE_FILE);
    } catch (e) { console.warn('[cache] could not save the offline copy:', e.message); }
  }, 400);
  if (liveCacheTimer.unref) liveCacheTimer.unref();
}
function liveCacheGet(key) { const entry = liveCacheStore[key]; return entry ? { value: entry.value, savedAt: entry.savedAt } : null; }
function liveCacheSet(key, value) { liveCacheStore[key] = { savedAt: new Date().toISOString(), value }; saveLiveCacheSoon(); }
function staleResult(value, savedAt) {
  return { ...(value || {}), stale: true, cachedAt: savedAt, source: 'Oracle live data (saved copy - database unreachable)' };
}


const demoRecords = [
  ['PUBLIC HEARING - SNGPL PETITION FOR DETERMINATION OF ESTIMATED REVENUE 27-02-2024','2024-02-27','p 24-4b-ogta 2024','Managing Director / CEO',3,'IT','IT-MIS','Head Office, Lahore(120)','sayyab.anwar'],
  ['COMPLAINT AGAINST MR SAQIB ARBAB 31-08-2020','2020-08-31','p 24-4b-ogta 2020','Dr. Abdul Basit Qureshi Registrar',2,'Accounts','Accounts','Head Office, Lahore(120)','sayyab.anwar'],
  ['SUI NORTHERN GAS PIPELINES LIMITED MOTION FOR REVIEW 23-02-2024','2024-02-23','p 24-4b-ogta 2024','Managing Director / CEO',13,'IT','IT-MIS','Head Office, Lahore(120)','sayyab.anwar'],
  ["SSGC'S CLAIM OF 06 BCV VOLUME RAISED IN FRR 02-05-2024",'2024-05-02','p 24-4b-ogta 2024','M. Muzammil Awais, Joint Executive Director (Gas)',3,'Finance','Finance','Head Office, Lahore(120)','sayyab.anwar'],
  ['Regulatory Impact Assessment (RIA) Rules & Guidelines','2024-06-27','p 24-4b-ogta 2024','Managing Director / CEO',4,'Accounts','Accounts','Head Office, Lahore(120)','sayyab.anwar'],
  ['SUI NORTHERN GAS PIPELINES LIMITED PETITION 02-02-2024','2024-02-02','p 24-4b-ogta 2024','Dr. Abdul Basit Qureshi, Registrar',4,'IT','IT-MIS','Head Office, Lahore(120)','sayyab.anwar'],
  ['HACKATHON ON REGULATORY REFORMS THROUGH PRINCIPLE BASED 06-07-2023','2023-07-06','p 24-4b-ogta 2023','Zulfiqar Ali, Director General',1,'Distribution Development','Planning','Head Office, Lahore(120)','muhammad.sufiyan'],
  ['VERIFICATION OF RECORD OF GAS DEVELOPMENT SURCHARGE 11-07-2023','2023-07-11','p 24-4b-ogta 2023','Chief Audit Officer',2,'Corrosion Central Control','Corrosion','Head Office, Lahore(120)','shakel.ahmad'],
  ['APPOINTMENT OF MEMBERS (GAS) OIL AND GAS REGULATORY AUTHORITY','2023-08-17','p 24-4b-ogta 2023','Registrar',1,'Administration','Administration','Head Office, Lahore(120)','muhammad.sufiyan'],
  ['NOTICE OF HEARING','2023-10-11','p 24-4b-ogta 2023','Registrar',1,'Finance','Finance','Head Office, Lahore(120)','sayyab.anwar'],
  ['MINISTRY OF ENERGY','2024-01-19','p 24-4b-ogta 2024','Section Officer',1,'Managing Director Office','MD Office','Head Office, Lahore(120)','sayyab.anwar'],
  ['SNGPL PETITION FOR DETERMINATION OF FINAL REVENUE','2024-03-12','p 24-4b-ogta 2024','Senior Registrar',4,'Store Section','Stores','Head Office, Lahore(120)','asif.khan'],
  ['Presentation on HR Cost 16-10-2023','2023-10-16','p 24-4b-ogta 2023','Deputy Executive Director (Finance-I)',2,'Accounts','Accounts','Head Office, Lahore(120)','asif.khan'],
  ['Meeting With Regard To Operational And Human Resource Issue 09-01-2024','2024-01-09','p 24-4b-ogta 2024','General Manager',13,'Corrosion Control','Corrosion','Lahore - East','shakel.ahmad'],
  ['Imprest Vouchers (July 89) (137 To 170)','1989-07-12','Imprest Mul-D-7-1989 (31)','Incharge Accounts Multan D',2,'Accounts','Accounts','Head Office, Lahore(120)','asif.khan'],
  ['Imprest Vouchers (June 89) (165 To 200)','1989-06-25','Imprest Mul-D-6-1989 (30)','Incharge Accounts Multan D',4,'Accounts','Accounts','Head Office, Lahore(120)','asif.khan'],
  ['Annual Accounts and Audit Report','2022-09-14','Accounts 2022','Director Finance',8,'Finance','Finance','Head Office, Lahore(120)','ahsan.nazir'],
  ['Pipeline Inspection and Maintenance Record','2024-04-22','Technical Records 2024','Chief Engineer',6,'Store Section','Stores','Gujranwala (D)','pervaiz.jajja'],
  ['Archive file awaiting scanning','2026-10-27','Pending scan','Records Supervisor',0,'Store Section','Stores','Head Office, Lahore(120)','ahsan.nazir','pending'],
  ['Departmental correspondence for archiving','2026-10-26','Pending scan','Records Supervisor',0,'IT','IT-MIS','Head Office, Lahore(120)','sayyab.anwar','pending']
].map((r, i) => ({ id: i + 1, subject:r[0], date:r[1], folder:r[2], from:r[3], pageCount:r[4], department:r[5], subDepartment:r[6], location:r[7], username:r[8], section:r[6], status:r[9] || 'archived', reference:`MA-${String(i+1).padStart(5,'0')}`, createdAt:new Date().toISOString(), isSample:true }));

const demoUsers = [
  ['admin','Manga Archive Admin','Admin','IT','IT-MIS','Head Office, Lahore(120)'],
  ['sayyab.anwar','Sayyab Anwar','Admin','Managing Director Office','IT-MIS','Head Office, Lahore(120)'],
  ['asif.khan','Muhammad Asif Khan','User','IT','IT-Ops','Head Office'],
  ['ahsan.nazir','Ahsan Nazir','User','Store Section','Stores','Head Office'],
  ['shakel.ahmad','Shakel Ahmad','User','Corrosion Central Control','Corrosion','Kot Lakhpat'],
  ['muhammad.sufiyan','Muhammad Sufiyan','User','Administration','Administration','Head Office'],
  ['ghias.qureshi','Ghias Qureshi','User','Accounts','Accounts','Head Office'],
  ['pervaiz.jajja','Pervaiz Ahmed Jajja','User','Store Section','Stores','Gujranwala (D)']
].map((u, i) => ({ id:i+1, username:u[0], name:u[1], role:u[2], department:u[3], subDepartment:u[4], location:u[5], passwordHash:null }));

function defaultStore() {
  return { version:1, users:demoUsers, records:demoRecords, movements:[], nextRecordId:21, nextUserId:9, nextMovementId:1, snapshot:{ archivedPages:291490, pendingPages:11263, scannedFiles:263, scannedDocuments:82 } };
}
function readStore() {
  fs.mkdirSync(DATA_DIR, { recursive:true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify(defaultStore(), null, 2));
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
let store = readStore();
function saveStore() { const tmp = DB_FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(store, null, 2)); fs.renameSync(tmp, DB_FILE); }
function passwordHash(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function passwordMatches(password, saved) {
  if (!saved) return false;
  const [salt, hash] = saved.split(':');
  const actual = Buffer.from(crypto.scryptSync(password, salt, 64).toString('hex'), 'hex');
  const expected = Buffer.from(hash || '', 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
if (!store.users.some(u => u.username === 'admin' && u.passwordHash)) {
  const admin = store.users.find(u => u.username === 'admin');
  if (admin) admin.passwordHash = passwordHash(process.env.ADMIN_PASSWORD || 'Archive@123');
  saveStore();
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', ...headers });
  res.end(JSON.stringify(body));
}
function cookieValue(req, name) {
  const part = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(name + '='));
  return part ? decodeURIComponent(part.slice(name.length + 1)) : '';
}
function safeUser(user) { const { passwordHash, ...publicUser } = user; return { ...publicUser, rights: loginAudit.getEffectiveRights(publicUser.username, publicUser.role).effective }; }
function parseBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = ''; req.on('data', chunk => { raw += chunk; if (raw.length > limit) { reject(Object.assign(new Error('Request is too large.'), { status:413 })); req.destroy(); } });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(Object.assign(new Error('Invalid JSON request.'), { status:400 })); } });
    req.on('error', reject);
  });
}
function clean(value, max = 4000) { return String(value ?? '').trim().slice(0, max); }
function requireSession(req, res, admin = false) {
  const sid = cookieValue(req, 'ma_session'); const session = sessions.get(sid);
  if (!session) { send(res, 401, { error:'Please sign in again.' }); return null; }
  const user = store.users.find(u => u.id === session.userId);
  if (!user) { sessions.delete(sid); send(res, 401, { error:'Please sign in again.' }); return null; }
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers['x-csrf-token'] !== session.csrf) { send(res, 403, { error:'Request could not be verified. Refresh and try again.' }); return null; }
  if (admin && user.role !== 'Admin') { send(res, 403, { error:'This action requires an administrator account.' }); return null; }
  loginAudit.touchSession(sid);
  return { session, user, sid };
}
function matchesFilters(record, q) {
  const query = clean(q.search, 300).toLowerCase();
  return (!query || Object.values(record).some(v => String(v ?? '').toLowerCase().includes(query)))
    && (!q.department || record.department === q.department)
    && (!q.location || record.location === q.location)
    && (!q.folder || record.folder === q.folder)
    && (!q.from || record.from === q.from)
    && (!q.section || record.section === q.section)
    && (!q.status || record.status === q.status)
    && (!q.username || record.username === q.username)
    && (!q.dateFrom || record.date >= q.dateFrom)
    && (!q.dateTo || record.date <= q.dateTo);
}
function recordsForUser(user, records) {
  return user.role === 'Admin' ? records : records.filter(r => String(r.department||'').trim().toLowerCase() === String(user.department||'').trim().toLowerCase());
}
function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i=0; i<text.length; i++) { const c=text[i]; if (quoted) { if (c==='"' && text[i+1]==='"') { cell+='"'; i++; } else if (c==='"') quoted=false; else cell+=c; } else if (c==='"') quoted=true; else if (c===',') { row.push(cell); cell=''; } else if (c==='\n') { row.push(cell.replace(/\r$/, '')); if (row.some(x=>x.trim())) rows.push(row); row=[]; cell=''; } else cell+=c; }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); if (row.some(x=>x.trim())) rows.push(row); }
  if (!rows.length) return [];
  const headers = rows.shift().map(h=>h.trim().toLowerCase().replace(/[ _-]+/g,''));
  const aliases = { subject:['subject','title','particulars','fld16'], date:['date','docdate','fld5'], folder:['folder','fld17'], from:['from','sender','origin','fld14'], pagecount:['pagecount','pages','totalpages','fld6'], department:['department','dept','fld18'], subdepartment:['subdepartment','subdept','section','fld15'], location:['location','userlocation','fld12'], username:['username','user'], reference:['reference','ref','docid'], status:['status'] };
  const idx = {}; for (const [key, names] of Object.entries(aliases)) idx[key]=headers.findIndex(h=>names.includes(h));
  return rows.map((r,i)=>({ id:0, subject:clean(r[idx.subject],1000)||`Imported record ${i+1}`, date:clean(r[idx.date],40), folder:clean(r[idx.folder],300), from:clean(r[idx.from],500), pageCount:Number(r[idx.pagecount])||0, department:clean(r[idx.department],200)||'N/A', subDepartment:clean(r[idx.subdepartment],200), location:clean(r[idx.location],300), username:clean(r[idx.username],150), reference:clean(r[idx.reference],150), status:/pending|progress/i.test(clean(r[idx.status],40))?'pending':'archived' }));
}
function summarize(records) {
  const byDept={}, byDate={}, byUser={}, scanMap={}; let archivedPages=0,pendingPages=0,archivedFiles=0,pendingFiles=0;
  for (const r of records) { const n=Number(r.pageCount)||0; if (r.status==='pending') { pendingPages+=n;pendingFiles++; } else { archivedPages+=n;archivedFiles++; } byDept[r.department||'N/A']=(byDept[r.department||'N/A']||0)+n; byDate[r.date||'Unknown']=(byDate[r.date||'Unknown']||0)+n; byUser[r.username||'Unassigned']=(byUser[r.username||'Unassigned']||0)+n;  if (r.status!=='pending' && r.date) { const k=r.date+'|'+(r.username||'unassigned'); scanMap[k]=(scanMap[k]||0)+n; } }
  const byScanUserDate=Object.entries(scanMap).map(([k,pages])=>{const [date,u]=k.split('|');return {date,user:u,pages};}).sort((x,y)=>x.date.localeCompare(y.date)||x.user.localeCompare(y.user));
  return { archivedPages,pendingPages,archivedFiles,pendingFiles,byDept,byUser,userDepartments:{},byDate,byScanUserDate,totalRecords:records.length };
}
const liveIdentityCache = new Map();
const LIVE_IDENTITY_CACHE_MS = 5 * 60 * 1000;
let mangaUserColumnsCache;
async function mangaUserColumns() {
  if (!mangaUserColumnsCache) {
    const rows=await oracle.query(`SELECT COLUMN_NAME FROM USER_TAB_COLUMNS WHERE TABLE_NAME='MANGA_USERS'`,{},100);
    mangaUserColumnsCache=new Set(rows.map(row=>String(row.COLUMN_NAME||'').toUpperCase()));
    if (!mangaUserColumnsCache.has('USERNAME')||!mangaUserColumnsCache.has('ROLE')||!mangaUserColumnsCache.has('DEPARTMENT')) throw new Error('MANGA_USERS is missing a required USERNAME, ROLE, or DEPARTMENT column.');
  }
  return mangaUserColumnsCache;
}

async function findLiveUser(username) {
  const cols=await mangaUserColumns();
  const subColumn=cols.has('SUB_DEPARTMENT')?'SUB_DEPARTMENT':cols.has('SECTION')?'SECTION':null;
  const locationColumn=cols.has('LOCATION')?'LOCATION':null;
  const projection=[`USER_ID AS ID`,`USERNAME`,`ROLE`,`DEPARTMENT`,subColumn?`${subColumn} AS USER_SECTION`:`NULL AS USER_SECTION`,locationColumn?`${locationColumn} AS USER_LOCATION`:`NULL AS USER_LOCATION`].join(', ');
  const rows=await oracle.query(`SELECT ${projection} FROM MANGA_USERS WHERE UPPER(TRIM(USERNAME))=UPPER(TRIM(:username))`,{username},2);
  if(rows.length!==1)return null;
  const row=rows[0],role=String(row.ROLE||'User').trim().toUpperCase()==='ADMIN'?'Admin':'User';
  return {username:String(row.USERNAME||username).trim(),name:String(row.USERNAME||username).trim(),role,department:String(row.DEPARTMENT||'').trim(),subDepartment:String(row.USER_SECTION||'').trim(),location:String(row.USER_LOCATION||'').trim()};
}
function companyAuthErrorMessage(error) {
  const text=String(error?.message||'');
  const code=(text.match(/\b(?:ORA|PLS|NJS|DPI|SP2)-\d{4,5}\b/i)||[])[0]?.toUpperCase();
  if (/ORACLE_PASSWORD is still a placeholder|ORACLE_CONNECT_STRING is still a placeholder|values are missing/i.test(text)) return text;
  if (/ORACLE_PASSWORD|ORACLE_USER/i.test(text)||/ORA-01017|ORA-28000|ORA-28001/i.test(text)) return `${code||'Oracle configuration'}: the app could not sign in to Oracle. Check ORACLE_USER and ORACLE_PASSWORD in .env. ORACLE_PASSWORD is the DATACENT database password, not the employee LDAP password.`;
  if (/ORA-12154|ORA-12514|ORA-12541|ORA-12170|ORA-12535|ORA-12545/i.test(text)) return `${code}: Oracle service/network connection failed. Check ORACLE_CONNECT_STRING, TNS_ADMIN, VPN/network access, and that SQL*Plus/Oracle can reach the company database.`;
  if (/PLS-00201|ORA-06550|PLS-00306|PLS-00904/i.test(text)) return `${code}: Oracle could not call DATACENT.AUTHENTICATE_LDAP_AD. Ask the DBA to verify the function exists and DATACENT has execute permission; also check the function argument names.`;
  if (/ORA-24247|ORA-29260|ORA-29273|ORA-29024/i.test(text)) return `${code}: Oracle could not reach or authenticate with the directory server. Ask IT/DBA to check Oracle-to-AD network access, ACL, and port 389 policy.`;
  if (/SQL\*Plus was not found|SQL\*Plus could not run|driver is not installed/i.test(text)) return 'Oracle client was not found. Set ORACLE_SQLPLUS_PATH to the full path of sqlplus.exe, or install the Oracle Node driver.';
  return `${code||'Oracle error'}: the company login check failed. See the server window for the detailed error, then check the Oracle service, DATACENT function access, and company network.`;
}

function rememberLiveUser(identity) {
  let user=store.users.find(entry=>entry.username.toLowerCase()===identity.username.toLowerCase());
  if(!user){user={id:store.nextUserId++,...identity,passwordHash:null};store.users.push(user);}
  else Object.assign(user,identity,{passwordHash:null});
  saveStore();
  liveIdentityCache.set(identity.username.toLowerCase(),{value:{...identity},expiresAt:Date.now()+LIVE_IDENTITY_CACHE_MS});
  return user;
}
let fileTrackingColumnsCache;
async function fileTrackingColumns() {
  if (!fileTrackingColumnsCache) {
    const rows=await oracle.query(`SELECT COLUMN_NAME FROM USER_TAB_COLUMNS WHERE TABLE_NAME='FILE_TRACKING'`,{},100);
    fileTrackingColumnsCache=new Set(rows.map(row=>String(row.COLUMN_NAME||'').toUpperCase()));
    if (!['ID','USER_NAME','FILE_NAME','FILE_TIME_IN','FILE_TIME_OUT','PAGE_COUNT','FILE_HANDOVER','CREATED_ON'].every(column=>fileTrackingColumnsCache.has(column))) throw new Error('FILE_TRACKING is missing one or more required columns.');
  }
  return fileTrackingColumnsCache;
}
async function liveIdentity(user) {
  const key=String(user.username||'').toLowerCase();
  const cached=liveIdentityCache.get(key);
  if(cached?.value&&cached.expiresAt>Date.now())return cached.value;
  if(cached?.promise)return cached.promise;
  const promise=(async()=>{
  const cols=await mangaUserColumns();const subColumn=cols.has('SUB_DEPARTMENT')?'SUB_DEPARTMENT':cols.has('SECTION')?'SECTION':null;const locationColumn=cols.has('LOCATION')?'LOCATION':null;
  const projection=[`ROLE`,`DEPARTMENT`,subColumn?`${subColumn} AS USER_SECTION`:`NULL AS USER_SECTION`,locationColumn?`${locationColumn} AS USER_LOCATION`:`NULL AS USER_LOCATION`].join(', ');
  const rows=await oracle.query(`SELECT ${projection} FROM MANGA_USERS WHERE UPPER(USERNAME)=UPPER(:username)`,{username:user.username},1);
  const row=rows[0];
  if(!row)throw Object.assign(new Error('This username is no longer enabled in MANGA_USERS.'),{status:403});
  return {...user,role:String(row.ROLE||user.role).trim().toUpperCase()==='ADMIN'?'Admin':'User',department:row.DEPARTMENT||'',subDepartment:row.USER_SECTION||'',location:row.USER_LOCATION||''};
  })().then(value=>{liveIdentityCache.set(key,{value,expiresAt:Date.now()+LIVE_IDENTITY_CACHE_MS});return value;}).catch(error=>{liveIdentityCache.delete(key);throw error;});
  liveIdentityCache.set(key,{promise});
  return promise;
}
async function liveDimensions(user) {
  if(String(user.role||'').toUpperCase()!=='ADMIN')return {departments:user.department?[user.department]:[],locations:[]};
  const archive=await fastSummary.summaryPart(user,'archive');
  return {departments:archive.departments||[],locations:archive.locations||[]};
}

const liveDepartmentSummaryCache = new Map();
const LIVE_DEPARTMENT_SUMMARY_CACHE_MS = 60 * 1000;
function liveDepartmentSummary(user) {
  const key='department-summary:v2:'+[String(user.role||'User').toUpperCase(),user.username,user.department].map(v=>String(v||'').toLowerCase()).join('|');
  return fastSummary.swr('dept:'+key,2*60*1000,()=>liveDepartmentSummaryRaw(user),key).then(value=>fastSummary.flag('dept:'+key,value));
}
async function liveDepartmentSummaryRaw(user) {
  const role=String(user.role||'User').toUpperCase();
  const key='department-summary:v2:'+ [role,user.username,user.department].map(v=>String(v||'').toLowerCase()).join('|');
  const cached=liveDepartmentSummaryCache.get(key);
  if(cached?.value&&cached.expiresAt>Date.now())return cached.value;
  if(cached?.promise)return cached.promise;
  const useMvArchive = await fastSummary.hasMview('MV_MANGA_ARCHIVE_SUMMARY');
  const useMvPending = await fastSummary.hasMview('MV_MANGA_PENDING_FILES');
  const promise=(async()=>{
    const [rows,pendingRows]=await Promise.all([
      oracle.query(
        useMvArchive
          ? `SELECT DEPARTMENT, USERNAME, SUM(TOTAL_FILES) AS TOTAL_FILES, SUM(TOTAL_PAGES) AS TOTAL_PAGES FROM MV_MANGA_ARCHIVE_SUMMARY WHERE LOWER(TRIM(USERNAME))=LOWER(TRIM(:username)) GROUP BY DEPARTMENT, USERNAME`
          : `SELECT M.FLD18 AS DEPARTMENT, D.FLD21 AS USERNAME, COUNT(*) AS TOTAL_FILES, SUM(CASE WHEN REGEXP_LIKE(TRIM(M.FLD6),'^[0-9]+$') THEN TO_NUMBER(TRIM(M.FLD6)) ELSE 0 END) AS TOTAL_PAGES FROM MA_STORE_SAYYAB_DB_PROD_SA_9@EASYARCPROD_DB M LEFT JOIN DOC14@EASYARCPROD_DB D ON D.DOCID=M.DOCID WHERE LOWER(TRIM(D.FLD21))=LOWER(TRIM(:username)) GROUP BY M.FLD18, D.FLD21`,
        {username:user.username},
        3000
      ),
      oracle.query(
        useMvPending
          ? `SELECT COUNT(DISTINCT CASE WHEN PAGE_COUNT > 0 THEN M_OID END) AS PENDING_FILES, NVL(SUM(PAGE_COUNT), 0) AS PENDING_PAGES FROM MV_MANGA_PENDING_FILES WHERE LOWER(TRIM(SCAN_USERNAME))=LOWER(TRIM(:username)) OR LOWER(TRIM(PENDING_WITH_USER))=LOWER(TRIM(:username))`
          : `SELECT COUNT(DISTINCT CASE WHEN NVL(TO_NUMBER(REGEXP_REPLACE(PG.SHORTVALUE,'[^0-9]','')),0)>0 THEN F.M_OID END) AS PENDING_FILES, SUM(NVL(TO_NUMBER(REGEXP_REPLACE(PG.SHORTVALUE,'[^0-9]','')),0)) AS PENDING_PAGES FROM DLCFILE@DOC5PROD_DB F JOIN DLCFIELD@DOC5PROD_DB PG ON PG.TO_DLCFILE=F.M_OID AND UPPER(PG.NAME)='PAGE_COUNT' JOIN DLCFILEUSERDATA@DOC5PROD_DB UD ON UD.TO_DLCFILE=F.M_OID JOIN DLCWORKFLOWSTEP@DOC5PROD_DB WFS ON WFS.ID=UD.LASTWORKFLOWSTEPID LEFT JOIN DLCFIELD@DOC5PROD_DB SU ON SU.TO_DLCFILE=F.M_OID AND UPPER(SU.NAME)='SCAN_USERNAME' WHERE UPPER(F.MULTILANGLABEL) LIKE '%MANGA STORE%' AND F.INCIRCULATION=1 AND WFS.FINISHDATE IS NULL AND LOWER(TRIM(SU.SHORTVALUE))=LOWER(TRIM(:username))`,
        {username:user.username},
        1
      )
    ]);
    const byDept={},byUser={},userDepartments={};let archivedPages=0,archivedFiles=0;
    for(const row of rows){const dept=String(row.DEPARTMENT||'N/A'),name=String(row.USERNAME||'Unassigned'),pages=Number(row.TOTAL_PAGES)||0,files=Number(row.TOTAL_FILES)||0;byDept[dept]=(byDept[dept]||0)+pages;byUser[name]=(byUser[name]||0)+pages;const ds=userDepartments[name]||(userDepartments[name]=[]);if(!ds.includes(dept))ds.push(dept);archivedPages+=pages;archivedFiles+=files;}
    const pending=pendingRows[0]||{};const currentUser={username:user.username,byDept:role==='ADMIN'?{...byDept}:user.department?{[user.department]:archivedPages}:{},archivedPages,archivedFiles,pendingPages:Number(pending.PENDING_PAGES)||0,pendingFiles:(Number(pending.PENDING_PAGES)||0)>0?Number(pending.PENDING_FILES)||0:0};
    return {source:'Oracle live data',accessRole:user.role,userDepartment:user.department||'',archivedPages,pendingPages:currentUser.pendingPages,archivedFiles,pendingFiles:currentUser.pendingFiles,byDept,byUser,userDepartments,currentUser,departments:Object.keys(byDept).sort()};
  })().then(value=>{liveDepartmentSummaryCache.set(key,{value,expiresAt:Date.now()+LIVE_DEPARTMENT_SUMMARY_CACHE_MS});liveCacheSet(key,value);return value;}).catch(error=>{liveDepartmentSummaryCache.delete(key);throw error;});
  liveDepartmentSummaryCache.set(key,{promise});return promise;
}

// Fast summary, materialized view cache & 5-minute cron job live in fast-summary.js
const fastSummary = require('./fast-summary').createSummaryService({ oracle, liveCacheGet, liveCacheSet, staleResult });
const cachedLiveSummary = (user, dashboardOnly = false) => fastSummary.cachedLiveSummary(user, dashboardOnly);
const LIVE_RECORDS_CACHE_MS = 5 * 60 * 1000;

function liveRecords(user, params, opts = {}) {
  const isAdmin = String(user.role || 'User').toUpperCase() === 'ADMIN';
  const sortedParams=Object.fromEntries(Object.keys(params).sort().map(key=>[key,params[key]]));
  const scopeUser = isAdmin ? 'admin' : `${user.username}|${user.department}|${user.subDepartment}`;
  const key='records:'+JSON.stringify([user.role,scopeUser,sortedParams]);
  const hasFilters=Object.entries(params).some(([name,value])=>!['page','perPage','exactCount'].includes(name)&&String(value||'').trim());
  const isBootstrapPage=Number(params.page||1)===1&&!hasFilters;
  const offlineKey=isBootstrapPage?(isAdmin?'records:v5:admin':'records:v4:'+user.role+'|'+user.username+'|'+String(user.department||'').toLowerCase()):null;
  return fastSummary.swr(key,LIVE_RECORDS_CACHE_MS,()=>queryLiveRecords(user,params),offlineKey).then(value=>{
    if(!opts.noPrefetch&&value&&value.hasMore&&!value.stale){const nextParams={...params,page:String((Number(params.page)||1)+1)};const nextKey='records:'+JSON.stringify([user.role,scopeUser,Object.fromEntries(Object.keys(nextParams).sort().map(k=>[k,nextParams[k]]))]);if(!fastSummary.has(nextKey))setImmediate(()=>liveRecords(user,nextParams,{noPrefetch:true}).catch(()=>{}));}
    return fastSummary.flag(key,value);
  }).catch(error=>{const saved=offlineKey&&liveCacheGet(offlineKey);if(saved){console.warn('[cache] showing the saved records - '+error.message);return staleResult(saved.value,saved.savedAt);}return {records:[],total:0,page:Number(params.page)||1,perPage:Number(params.perPage)||25,hasMore:false,stale:true,source:'Oracle unavailable',note:error.message};});
}
const recordCursors = new Map();
function rememberCursor(key,docId){ if(!Number.isFinite(docId))return; if(recordCursors.size>=5000)recordCursors.delete(recordCursors.keys().next().value); recordCursors.set(key,docId); }
function recordsScopeKey(user,params){ const p={...params};delete p.page;delete p.exactCount; return JSON.stringify([user.role,user.username,user.department,user.subDepartment,Object.keys(p).sort().map(k=>[k,p[k]])]); }

async function queryLiveRecords(user, params) {
  const identity=user;
  const page=Math.max(1,Number(params.page)||1),perPage=Math.min(100,Math.max(10,Number(params.perPage)||25));
  const role=String(identity.role||'User').toUpperCase();
  const useMv=await fastSummary.hasMview('MV_MANGA_ARCHIVE_RECORDS');
  const scopeKey=recordsScopeKey(user,params);
  const cursor=page>1?recordCursors.get(scopeKey+'|'+page):undefined;
  const binds={fetchLimit:perPage+1};
  if(cursor===undefined)binds.pageOffset=(page-1)*perPage;else binds.cursorDocId=cursor;
  const conditions=[];
  if(role==='ADMIN'){
    const department=clean(params.department,200);
    if(department){conditions.push('M.FLD18=:department');binds.department=department;}
  }else{
    const department=clean(identity.department,200);
    if(!department)return {records:[],total:0,page,perPage,hasMore:false,source:'Oracle live data'};
    conditions.push('M.FLD18=:userDepartment');binds.userDepartment=department;
  }
  const locCol=useMv?'M.D_FLD12':'D.FLD12';
  const subCol=useMv?'M.D_FLD15':'D.FLD15';
  const usrCol=useMv?'M.D_FLD21':'D.FLD21';
  const filters=[
    ['location',params.location,locCol,300,false],
    ['folder',params.folder,'M.FLD17',300,false],
    ['fromValue',params.from,'M.FLD14',500,false],
    ['subDepartment',params.subDepartment,subCol,200,false],
    ['usernameFilter',params.username,usrCol,150,true]
  ];
  for(const [key,value,column,max,ci] of filters){const cleaned=clean(value,max);if(cleaned){conditions.push(ci?`LOWER(TRIM(${column}))=LOWER(TRIM(:${key}))`:`${column}=:${key}`);binds[key]=cleaned;}}
  const dateFrom=clean(params.dateFrom,40),dateTo=clean(params.dateTo,40);
  if(dateFrom){conditions.push("M.FLD5>=TO_DATE(:dateFrom,'YYYY-MM-DD')");binds.dateFrom=dateFrom;}
  if(dateTo){conditions.push("M.FLD5<TO_DATE(:dateTo,'YYYY-MM-DD')+1");binds.dateTo=dateTo;}
  const search=clean(params.search,300);
  if(search){conditions.push(`(UPPER(M.FLD16) LIKE '%'||UPPER(:search)||'%' OR UPPER(M.FLD17) LIKE '%'||UPPER(:search)||'%' OR UPPER(${usrCol}) LIKE '%'||UPPER(:search)||'%' OR TO_CHAR(M.DOCID) LIKE '%'||:search||'%')`);binds.search=search;}
  const from=useMv?`FROM MV_MANGA_ARCHIVE_RECORDS M`:`FROM MA_STORE_SAYYAB_DB_PROD_SA_9@EASYARCPROD_DB M LEFT JOIN DOC14@EASYARCPROD_DB D ON M.DOCID=D.DOCID`;
  const where=conditions.length?`WHERE ${conditions.join(' AND ')}`:'';
  const pageWhere=cursor!==undefined?(where?`${where} AND M.DOCID<:cursorDocId`:'WHERE M.DOCID<:cursorDocId'):where;
  const urlPrefix='http://Prod-archive.sngpl.com.pk/experience/?MQ&lc=en&HL=Default&NOB&BS&DR=Unit=Default/Instance=Default/Pool=MANGA_STORE_SAYYAB_DB/Document=Manga_Store_Sayyab.';
  const dCols=useMv?`M.D_FLD15, M.D_FLD21, M.D_FLD12`:`D.FLD15 AS D_FLD15, D.FLD21 AS D_FLD21, D.FLD12 AS D_FLD12`;
  const innerSql=`SELECT M.DOCID, M.FLD18, M.FLD16, M.FLD5, M.FLD14, M.FLD17, M.FLD15, M.FLD6, M.FLD10, M.FLD4, M.FLD9, M.FLD1, ${dCols} ${from} ${pageWhere} ORDER BY M.DOCID DESC ${cursor!==undefined?'':'OFFSET :pageOffset ROWS '}FETCH NEXT :fetchLimit ROWS ONLY`;
  const selectSql=`SELECT '${urlPrefix}'||X.DOCID AS DOCID_URL, X.DOCID AS REFERENCE, INITCAP(TRIM(REGEXP_REPLACE(LOWER(X.FLD18),'( department| office)$','',1,1,'i'))) AS DEPARTMENT, X.FLD16 AS SUBJECT, X.FLD5 AS ARCHIVE_DATE, X.FLD14 AS FROM_PERSON, X.FLD17 AS FOLDER, X.FLD15 AS SECTION, CASE WHEN REGEXP_LIKE(TRIM(X.FLD6),'^[0-9]+$') THEN TO_NUMBER(TRIM(X.FLD6)) ELSE 0 END AS PAGECOUNT, 'FLOOR : '||X.FLD10||', RACK : '||X.FLD4||', ROW : '||X.FLD9||', SHELF : '||X.FLD1 AS PHYSICAL_LOCATION, X.D_FLD15 AS SUB_DEPARTMENT, X.D_FLD21 AS USERNAME, X.D_FLD12 AS USER_LOCATION FROM (${innerSql}) X ORDER BY X.DOCID DESC`;
  const legacySql=`SELECT '${urlPrefix}'||M.DOCID AS DOCID_URL, M.DOCID AS REFERENCE, INITCAP(TRIM(REGEXP_REPLACE(LOWER(M.FLD18),'( department| office)$','',1,1,'i'))) AS DEPARTMENT, M.FLD16 AS SUBJECT, M.FLD5 AS ARCHIVE_DATE, M.FLD14 AS FROM_PERSON, M.FLD17 AS FOLDER, M.FLD15 AS SECTION, CASE WHEN REGEXP_LIKE(TRIM(M.FLD6),'^[0-9]+$') THEN TO_NUMBER(TRIM(M.FLD6)) ELSE 0 END AS PAGECOUNT, 'FLOOR : '||M.FLD10||', RACK : '||M.FLD4||', ROW : '||M.FLD9||', SHELF : '||M.FLD1 AS PHYSICAL_LOCATION, ${subCol} AS SUB_DEPARTMENT, ${usrCol} AS USERNAME, ${locCol} AS USER_LOCATION ${from} ${where} OFFSET :pageOffset ROWS FETCH NEXT :fetchLimit ROWS ONLY`;
  const countBinds=Object.fromEntries(Object.entries(binds).filter(([key])=>!['pageOffset','fetchLimit','cursorDocId'].includes(key)));
  const legacyBinds={...countBinds,pageOffset:(page-1)*perPage,fetchLimit:perPage+1};
  const pageQuery=oracle.query(selectSql,binds,perPage+1).catch(error=>{
    if(!/ORA-0(0904|0900|0923|0933|0907|0936|1036|1008)/.test(String(error.message||'')))throw error;
    console.warn('[records] fast query form rejected ('+String(error.message).split('\n')[0]+') - using the previous form');
    return oracle.query(legacySql,legacyBinds,perPage+1);
  });
  const [rows,countRows]=await Promise.all([
    pageQuery,
    params.exactCount==='1'?oracle.query(`SELECT COUNT(*) AS TOTAL ${from} ${where}`,countBinds,1):Promise.resolve(null)
  ]);
  const hasMore=rows.length>perPage;const pageRows=rows.slice(0,perPage);
  if(hasMore&&pageRows.length){rememberCursor(scopeKey+'|'+(page+1),Number(pageRows[pageRows.length-1].REFERENCE));}const total=countRows?Number(countRows[0]?.TOTAL)||0:(hasMore?page*perPage+1:(page-1)*perPage+pageRows.length);
  return {records:pageRows.map(r=>({id:String(r.REFERENCE),reference:String(r.REFERENCE||''),archiveUrl:r.DOCID_URL,subject:r.SUBJECT||'',date:r.ARCHIVE_DATE?new Date(r.ARCHIVE_DATE).toISOString().slice(0,10):'',folder:r.FOLDER||'',from:r.FROM_PERSON||'',pageCount:Number(r.PAGECOUNT)||0,department:r.DEPARTMENT||'',subDepartment:r.SUB_DEPARTMENT||r.SECTION||'',location:r.PHYSICAL_LOCATION||'',username:r.USERNAME||'',userLocation:r.USER_LOCATION||'',status:'archived'})),total,page,perPage,hasMore,source:'Oracle live data',mvBacked:useMv};
}

function cachedLoginData(user) {
  if(!oracle.enabled())return null;
  const isAdmin = String(user.role || 'User').toUpperCase() === 'ADMIN';
  const recordsKey = isAdmin ? 'records:v5:admin' : 'records:v4:'+user.role+'|'+user.username+'|'+String(user.department||'').toLowerCase();
  const records = liveCacheGet(recordsKey) || (isAdmin ? liveCacheGet('records:v4:Admin|'+user.username+'|'+String(user.department||'').toLowerCase()) : null);
  const summaryKey = isAdmin
    ? 'summary:v6|admin|full'
    : 'summary:'+[ 'v6', user.role, user.username, user.department, user.subDepartment, 'full' ].map(v=>String(v||'').toLowerCase()).join('|');
  const summary = liveCacheGet(summaryKey)
    || liveCacheGet('summary:v6|admin|dashboard')
    || liveCacheGet('summary:'+[ 'v5', user.role, user.username, user.department, user.subDepartment, 'full' ].map(v=>String(v||'').toLowerCase()).join('|'))
    || liveCacheGet('summary:'+[ 'v5', user.role, user.username, user.department, user.subDepartment, 'dashboard' ].map(v=>String(v||'').toLowerCase()).join('|'));
  const pendingUsersKey = 'pending-users:v1:' + (isAdmin ? 'admin' : [user.role, user.department].map(v=>String(v||'').toLowerCase()).join('|'));
  const pendingFilesKey = 'pending-files:v2:' + (isAdmin ? 'admin' : [user.role, user.department].map(v=>String(v||'').toLowerCase()).join('|'));
  const archiveBreakdownKey = 'archive-breakdown:v1:' + (isAdmin ? 'admin' : [user.role, user.department].map(v=>String(v||'').toLowerCase()).join('|'));
  return {
    records: records?.value || null,
    recordsSavedAt: records?.savedAt || null,
    summary: summary?.value || null,
    pendingUsers: liveCacheGet(pendingUsersKey)?.value || null,
    pendingFiles: liveCacheGet(pendingFilesKey)?.value || null,
    archiveBreakdown: liveCacheGet(archiveBreakdownKey)?.value || null
  };
}
function setSessionCookie(res, sid, req) {
  const isHttps = !!(req?.socket?.encrypted || String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase() === 'https');
  const secure = isHttps ? '; Secure' : '';
  res.setHeader('Set-Cookie', `ma_session=${encodeURIComponent(sid)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200${secure}`);
}

async function api(req, res, url) {
  const route = url.pathname;
  if (route === '/api/session' && req.method === 'GET') {
    const sid = cookieValue(req,'ma_session'); const s=sessions.get(sid);
    if (s && await loginAudit.isSessionRevoked(sid)) { sessions.delete(sid); res.setHeader('Set-Cookie','ma_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); return send(res,200,{ user:null, csrf:null, oracleEnabled:oracle.enabled(), authMode:oracle.enabled()?'oracle-ldap':'local', cached:null }); }
    const u=s&&store.users.find(x=>x.id===s.userId);
    if (u) await loginAudit.syncRights();
    return send(res,200,{ user:u?safeUser(u):null, csrf:s?.csrf||null, oracleEnabled:oracle.enabled(), authMode:oracle.enabled()?'oracle-ldap':'local', cached:u?cachedLoginData(u):null });
  }
  if (route === '/api/login' && req.method === 'POST') {
    const data=await parseBody(req); const username=clean(data.username,150); const password=String(data.password||'');
    const authMethod = oracle.enabled() ? 'LDAP / AD' : 'Local password';
    const lock = await loginAudit.checkLock(username);
    if (lock) {
      const known = store.users.find(u => u.username.toLowerCase() === username.toLowerCase()) || null;
      await loginAudit.recordFailure(username, req, authMethod, `Account locked — unlocks ${lock.unlocksAt}`, known, true);
      return send(res, 429, { error: `Account locked after 5 failed attempts — unlocks at ${lock.unlocksAt}.` });
    }
    let user;
    if(oracle.enabled()) {
      if(!password){ await loginAudit.recordFailure(username, req, authMethod, 'Missing password'); return send(res,401,{error:'Username or password is incorrect.'}); }
      const mapped=await findLiveUser(username);
      if(!mapped){ await loginAudit.recordFailure(username, req, authMethod, 'Unknown username'); return send(res,401,{error:'Username or password is incorrect.'}); }
      let valid;
      try { valid=await oracle.authenticateLdap(mapped.username,password); }
      catch(error) {
        const detail=String(error.message||'Oracle authentication call failed').replaceAll(password,'[redacted]');
        console.warn('[company-login] DATACENT.AUTHENTICATE_LDAP_AD call failed:',detail);
        await loginAudit.recordFailure(mapped.username, req, authMethod, 'Directory / Oracle error', mapped);
        return send(res,503,{error:companyAuthErrorMessage(error)});
      }
      if(!valid){
        const resFail = await loginAudit.recordFailure(mapped.username, req, authMethod, 'Invalid LDAP password', mapped);
        if (resFail.lockedUntil) return send(res, 429, { error: `Too many failed attempts. Account locked for 15 minutes.` });
        return send(res,401,{error:'Username or password is incorrect.'});
      }
      user=rememberLiveUser(mapped);
      fastSummary.warmUser(user,[()=>liveDepartmentSummary(user),()=>liveRecords(user,{page:'1',perPage:'10'}),()=>liveRecords(user,{page:'1',perPage:'25'})]);
    } else {
      const localName=username.toLowerCase(); user=store.users.find(u=>u.username.toLowerCase()===localName);
      if(!user||!passwordMatches(password,user.passwordHash)){
        const resFail = await loginAudit.recordFailure(username, req, authMethod, user ? 'Invalid password' : 'Unknown username', user || null);
        if (resFail.lockedUntil) return send(res, 429, { error: `Too many failed attempts. Account locked for 15 minutes.` });
        return send(res,401,{error:'Username or password is incorrect.'});
      }
    }
    const sid=crypto.randomBytes(32).toString('hex'); const csrf=crypto.randomBytes(24).toString('hex'); sessions.set(sid,{userId:user.id,csrf,createdAt:Date.now()}); await loginAudit.recordSuccess(user, sid, req, authMethod); await loginAudit.syncRights(); setSessionCookie(res,sid,req); return send(res,200,{user:safeUser(user),csrf,oracleEnabled:oracle.enabled(),authMode:oracle.enabled()?'oracle-ldap':'local',cached:cachedLoginData(user)});
  }
  if (route === '/api/logout' && req.method === 'POST') { const sid=cookieValue(req,'ma_session'); await loginAudit.recordLogout(sid); sessions.delete(sid); res.setHeader('Set-Cookie','ma_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); return send(res,200,{ok:true}); }
  const auth=requireSession(req,res); if (!auth) return; const { user, sid }=auth;
  if (await loginAudit.isSessionRevoked(sid)) { sessions.delete(sid); res.setHeader('Set-Cookie','ma_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); return send(res,401,{ error:'Your session was signed out by an administrator. Please sign in again.' }); }
  if(oracle.enabled()) { const identity=await liveIdentity(user); Object.assign(user,{role:identity.role,department:identity.department,subDepartment:identity.subDepartment}); }
  if (route==='/api/data-status' && req.method==='GET') {
    const status = await fastSummary.swr('oracle:data-status', 60 * 1000, () => oracle.status());
    return send(res, 200, status);
  }
  if (route==='/api/cron-status' && req.method==='GET') return send(res, 200, fastSummary.cronStatus());
  if (route==='/api/cron-refresh' && req.method==='POST') {
    if (user.role !== 'Admin') return send(res, 403, { error: 'Only administrators can refresh materialized views.' });
    const b = await parseBody(req).catch(() => ({}));
    const status = await fastSummary.runCronNow({ refreshOracleMviews: b.refreshMviews !== false });
    return send(res, 200, status);
  }
  if (route==='/api/login-logs' && req.method==='GET') {
    if (user.role !== 'Admin') return send(res, 403, { error: 'Only administrators can view the User Login Log.' });
    return send(res, 200, await loginAudit.getDashboardData(sid));
  }
  if (route==='/api/login-logs/unlock' && req.method==='POST') {
    if (user.role !== 'Admin') return send(res, 403, { error: 'Only administrators can unlock accounts.' });
    const b = await parseBody(req);
    const uname = clean(b.username, 150);
    if (!uname) return send(res, 400, { error: 'Username is required.' });
    await loginAudit.unlockUser(uname);
    return send(res, 200, { ok: true, username: uname });
  }
  if (route==='/api/login-logs/signout' && req.method==='POST') {
    if (user.role !== 'Admin') return send(res, 403, { error: 'Only administrators can sign out user sessions.' });
    const b = await parseBody(req);
    const logId = clean(b.logId, 80);
    if (!logId) return send(res, 400, { error: 'Session logId is required.' });
    const result = await loginAudit.forceSignOut(logId, user.username);
    if (!result) return send(res, 404, { error: 'Session entry not found.' });
    const selfSignedOut = Boolean(result.sid && result.sid === sid);
    if (selfSignedOut) res.setHeader('Set-Cookie','ma_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    return send(res, 200, { ...result, selfSignedOut });
  }
  if (route==='/api/my-login-history' && req.method==='GET') {
    return send(res, 200, { history: await loginAudit.getMyHistory(user.username, sid) });
  }
  const rightsMatch = route.match(/^\/api\/user-rights\/([^/]+)$/);
  if (rightsMatch && req.method === 'GET') {
    if (user.role !== 'Admin') return send(res, 403, { error: 'Only administrators can view user rights.' });
    const targetUsername = decodeURIComponent(rightsMatch[1]);
    const targetRole = url.searchParams.get('role') || store.users.find(u => u.username.toLowerCase() === targetUsername.toLowerCase())?.role || 'User';
    await loginAudit.syncRights(true);
    return send(res, 200, { username: targetUsername, role: targetRole, ...loginAudit.getEffectiveRights(targetUsername, targetRole) });
  }
  if (rightsMatch && req.method === 'PUT') {
    if (user.role !== 'Admin') return send(res, 403, { error: 'Only administrators can edit user rights.' });
    const targetUsername = decodeURIComponent(rightsMatch[1]);
    const b = await parseBody(req);
    const targetRole = clean(b.role, 40) || store.users.find(u => u.username.toLowerCase() === targetUsername.toLowerCase())?.role || 'User';
    const updated = await loginAudit.setUserRights(targetUsername, targetRole, b.reset ? { reset: true } : (b.rights || {}), user.username);
    return send(res, 200, { ok: true, username: targetUsername, role: targetRole, ...updated });
  }
  if (oracle.enabled()) {
    if (req.method!=='GET'&&(route.startsWith('/api/movements')||route.startsWith('/api/users'))){const pre=route.startsWith('/api/movements')?'movements:':'users:';fastSummary.invalidate(pre);res.once('finish',()=>fastSummary.invalidate(pre));}
    if (route==='/api/department-summary' && req.method==='GET') return send(res,200,await liveDepartmentSummary(user));
    if (route==='/api/dimensions' && req.method==='GET') return send(res,200,await liveDimensions(user));
    if (route==='/api/pending-pages' && req.method==='GET') return send(res,200,await fastSummary.pendingUsers(user,{scope:url.searchParams.get('scope')==='mine'?'mine':'all'}));
    if (route==='/api/pending-files' && req.method==='GET') return send(res,200,await fastSummary.pendingFiles(user,{scope:url.searchParams.get('scope')==='mine'?'mine':'all',includeZero:url.searchParams.get('includeZero')==='1'}));
    if (route==='/api/archive-breakdown' && req.method==='GET') return send(res,200,await fastSummary.archiveBreakdown(user,{scope:url.searchParams.get('scope')==='mine'?'mine':'all'}));
    if (route==='/api/summary' && req.method==='GET') {
      const part=url.searchParams.get('part');
      if(part&&fastSummary.SUMMARY_PARTS.includes(part))return send(res,200,await fastSummary.summaryPartResponse(user,part));
      return send(res,200,await cachedLiveSummary(user,url.searchParams.get('view')==='dashboard'));
    }
    if (route==='/api/records' && req.method==='GET') return send(res,200,await liveRecords(user,Object.fromEntries(url.searchParams)));
    if ((route==='/api/records' && req.method!=='GET') || (/^\/api\/records\/\d+$/.test(route) && req.method!=='GET') || route==='/api/import/csv') return send(res,403,{error:'Archive records are owned by the linked archive database and are read-only in this app.'});
    if (route==='/api/users' && req.method==='GET') {
      if(user.role!=='Admin')return send(res,403,{error:'Only administrators can view application users.'});
      const cols=await mangaUserColumns();const subColumn=cols.has('SUB_DEPARTMENT')?'SUB_DEPARTMENT':cols.has('SECTION')?'SECTION':null;const locationColumn=cols.has('LOCATION')?'LOCATION':null;
      const projection=[`USER_ID AS ID`,`USERNAME`,`ROLE`,`DEPARTMENT`,subColumn?`${subColumn} AS SUB_DEPARTMENT`:`NULL AS SUB_DEPARTMENT`,locationColumn?`${locationColumn} AS LOCATION`:`NULL AS LOCATION`].join(', ');
      const rows=await fastSummary.swr('users:list',30*1000,()=>oracle.query(`SELECT ${projection} FROM MANGA_USERS ORDER BY USERNAME`,{},2000));
      return send(res,200,{users:rows.map(r=>({id:r.ID,username:r.USERNAME,name:r.USERNAME,role:r.ROLE||'User',department:r.DEPARTMENT||'',subDepartment:r.SUB_DEPARTMENT||'',location:r.LOCATION||''}))});
    }
    if(route==='/api/users'&&req.method==='POST'){
      if(user.role!=='Admin')return send(res,403,{error:'Only administrators can manage users.'});const b=await parseBody(req);const username=clean(b.username,50);if(!username)return send(res,400,{error:'Username is required.'});const cols=await mangaUserColumns();const subColumn=cols.has('SUB_DEPARTMENT')?'SUB_DEPARTMENT':cols.has('SECTION')?'SECTION':null;const locationColumn=cols.has('LOCATION')?'LOCATION':null;const columns=['USERNAME','ROLE','DEPARTMENT',...(subColumn?[subColumn]:[]),...(locationColumn?[locationColumn]:[])];const values=[':username',':role',':department',...(subColumn?[':section']:[]),...(locationColumn?[':location']:[])];const binds={username,role:b.role==='Admin'?'Admin':'User',department:clean(b.department,255)};if(subColumn)binds.section=clean(b.subDepartment,100);if(locationColumn)binds.location=clean(b.location,255);await oracle.execute(`INSERT INTO MANGA_USERS (${columns.join(', ')}) VALUES (${values.join(', ')})`,binds);liveIdentityCache.delete(username.toLowerCase());const rows=await oracle.query(`SELECT USER_ID AS ID FROM MANGA_USERS WHERE UPPER(USERNAME)=UPPER(:username)`,{username},1);if(!store.users.some(u=>u.username.toLowerCase()===username.toLowerCase()))store.users.push({id:store.nextUserId++,username,name:clean(b.name,200)||username,role:binds.role,department:binds.department,subDepartment:binds.section,location:binds.location,passwordHash:null});saveStore();return send(res,201,{user:{id:rows[0]?.ID,username,name:username,role:binds.role,department:binds.department,subDepartment:binds.section,location:binds.location}});
    }
    const liveUserMatch=route.match(/^\/api\/users\/(\d+)$/);
    if(liveUserMatch&&req.method==='PUT'){
      if(user.role!=='Admin')return send(res,403,{error:'Only administrators can manage users.'});const id=Number(liveUserMatch[1]),b=await parseBody(req),oldRows=await oracle.query(`SELECT USERNAME FROM MANGA_USERS WHERE USER_ID=:id`,{id},1);if(!oldRows.length)return send(res,404,{error:'User not found.'});const cols=await mangaUserColumns();const subColumn=cols.has('SUB_DEPARTMENT')?'SUB_DEPARTMENT':cols.has('SECTION')?'SECTION':null;const locationColumn=cols.has('LOCATION')?'LOCATION':null;const oldName=oldRows[0].USERNAME,localExisting=store.users.find(u=>u.username.toLowerCase()===String(oldName).toLowerCase()),username=clean(b.username,50),role=b.role==='Admin'?'Admin':'User',department=clean(b.department,255),subDepartment=clean(b.subDepartment,100),location=clean(b.location,255);if(String(oldName).toLowerCase()===user.username.toLowerCase()&&role!=='Admin')return send(res,400,{error:'You cannot remove your own administrator access.'});const sets=['USERNAME=:username','ROLE=:role','DEPARTMENT=:department',...(subColumn?[`${subColumn}=:section`]:[]),...(locationColumn?[`${locationColumn}=:location`]:[])];await oracle.execute(`UPDATE MANGA_USERS SET ${sets.join(', ')} WHERE USER_ID=:id`,{username,role,department,...(subColumn?{section:subDepartment}:{}),...(locationColumn?{location}:{}),id});liveIdentityCache.delete(String(oldName).toLowerCase());liveIdentityCache.delete(username.toLowerCase());let local=localExisting;if(local){local.username=username;local.name=clean(b.name,200)||username;local.role=role;local.department=department;local.subDepartment=subDepartment;local.location=location;local.passwordHash=null;}else{store.users.push({id:store.nextUserId++,username,name:clean(b.name,200)||username,role,department,subDepartment,location,passwordHash:null});}saveStore();return send(res,200,{ok:true});
    }
    if(liveUserMatch&&req.method==='DELETE'){
      if(user.role!=='Admin')return send(res,403,{error:'Only administrators can manage users.'});const id=Number(liveUserMatch[1]),rows=await oracle.query(`SELECT USERNAME FROM MANGA_USERS WHERE USER_ID=:id`,{id},1);if(!rows.length)return send(res,404,{error:'User not found.'});if(String(rows[0].USERNAME).toLowerCase()===user.username.toLowerCase())return send(res,400,{error:'You cannot delete the user account you are signed in with.'});await oracle.execute(`DELETE FROM MANGA_USERS WHERE USER_ID=:id`,{id});liveIdentityCache.delete(String(rows[0].USERNAME).toLowerCase());store.users=store.users.filter(u=>u.username.toLowerCase()!==String(rows[0].USERNAME).toLowerCase());saveStore();return send(res,200,{ok:true});
    }
    if(route==='/api/movements'&&req.method==='GET'){
      const cols=await fileTrackingColumns();const rows=await fastSummary.swr('movements:list',15*1000,()=>oracle.query(`SELECT ID, USER_NAME, FILE_NAME, FILE_TIME_IN, FILE_TIME_OUT, PAGE_COUNT, FILE_HANDOVER, CREATED_ON, ${cols.has('REMARKS')?'REMARKS':'NULL AS REMARKS'} FROM FILE_TRACKING ORDER BY CREATED_ON DESC`,{},500));
      return send(res,200,{supportsRemarks:cols.has('REMARKS'),movements:rows.map(r=>({id:Number(r.ID),recordId:null,fileName:r.FILE_NAME||'',username:r.USER_NAME||'',userName:r.USER_NAME||'',fileTimeIn:r.FILE_TIME_IN||'',fileTimeOut:r.FILE_TIME_OUT||'',action:r.FILE_TIME_OUT?'OUT':'IN',time:r.FILE_TIME_OUT||r.FILE_TIME_IN||r.CREATED_ON,handover:r.FILE_HANDOVER||'',pageCount:Number(r.PAGE_COUNT)||0,remarks:r.REMARKS||''}))});
    }
    if(route==='/api/movements'&&req.method==='POST'){
      const b=await parseBody(req);const fileName=clean(b.fileName,255);if(!fileName)return send(res,400,{error:'File name is required.'});
      const fileTimeIn=clean(b.fileTimeIn,16)||null,fileTimeOut=clean(b.fileTimeOut,16)||null;
      if(fileTimeIn&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(fileTimeIn)||fileTimeOut&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(fileTimeOut))return send(res,400,{error:'Enter valid File Time In and File Time Out values.'});
      const pageCount=b.pageCount===''||b.pageCount==null?null:Number(b.pageCount);if(pageCount!==null&&(!Number.isInteger(pageCount)||pageCount<0))return send(res,400,{error:'Page count must be a non-negative whole number.'});
      const cols=await fileTrackingColumns();if(clean(b.remarks,255)&&!cols.has('REMARKS'))return send(res,409,{error:'The connected FILE_TRACKING table has no REMARKS column. The current connection contains existing rows, but its schema does not match the export.'});
      const username=user.role==='Admin'?clean(b.userName,100)||user.username:user.username;
      const binds={username,fileName,fileTimeIn,fileTimeOut,pageCount,handover:clean(b.handover,100)||null};
      const columns=['USER_NAME','FILE_NAME','FILE_TIME_IN','FILE_TIME_OUT','PAGE_COUNT','FILE_HANDOVER'];const values=[':username',':fileName',`CASE WHEN :fileTimeIn IS NULL THEN NULL ELSE TO_TIMESTAMP(:fileTimeIn, 'YYYY-MM-DD"T"HH24:MI') END`,`CASE WHEN :fileTimeOut IS NULL THEN NULL ELSE TO_TIMESTAMP(:fileTimeOut, 'YYYY-MM-DD"T"HH24:MI') END`,':pageCount',':handover'];
      if(cols.has('REMARKS')){columns.push('REMARKS');values.push(':remarks');binds.remarks=clean(b.remarks,255)||null;}
      await oracle.execute(`INSERT INTO FILE_TRACKING (${columns.join(', ')}) VALUES (${values.join(', ')})`,binds);return send(res,201,{ok:true});
    }
    const movementMatch=route.match(/^\/api\/movements\/(\d+)$/);
    if(movementMatch&&req.method==='PUT'){
      const b=await parseBody(req);const id=Number(movementMatch[1]),fileName=clean(b.fileName,255);if(!fileName)return send(res,400,{error:'File name is required.'});
      const fileTimeIn=clean(b.fileTimeIn,16)||null,fileTimeOut=clean(b.fileTimeOut,16)||null;
      if(fileTimeIn&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(fileTimeIn)||fileTimeOut&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(fileTimeOut))return send(res,400,{error:'Enter valid File Time In and File Time Out values.'});
      const pageCount=b.pageCount===''||b.pageCount==null?null:Number(b.pageCount);if(pageCount!==null&&(!Number.isInteger(pageCount)||pageCount<0))return send(res,400,{error:'Page count must be a non-negative whole number.'});
      const cols=await fileTrackingColumns();if(clean(b.remarks,255)&&!cols.has('REMARKS'))return send(res,409,{error:'The connected FILE_TRACKING table has no REMARKS column. The current connection contains existing rows, but its schema does not match the export.'});
      const username=user.role==='Admin'?clean(b.userName,100)||user.username:user.username;
      const binds={id,username,fileName,fileTimeIn,fileTimeOut,pageCount,handover:clean(b.handover,100)||null};
      const sets=['USER_NAME=:username','FILE_NAME=:fileName',`FILE_TIME_IN=CASE WHEN :fileTimeIn IS NULL THEN NULL ELSE TO_TIMESTAMP(:fileTimeIn, 'YYYY-MM-DD"T"HH24:MI') END`,`FILE_TIME_OUT=CASE WHEN :fileTimeOut IS NULL THEN NULL ELSE TO_TIMESTAMP(:fileTimeOut, 'YYYY-MM-DD"T"HH24:MI') END`,'PAGE_COUNT=:pageCount','FILE_HANDOVER=:handover'];if(cols.has('REMARKS')){sets.push('REMARKS=:remarks');binds.remarks=clean(b.remarks,255)||null;}
      const result=await oracle.execute(`UPDATE FILE_TRACKING SET ${sets.join(', ')} WHERE ID=:id`,binds);
      if(result.rowsAffected===0)return send(res,404,{error:'File movement was not found.'});return send(res,200,{ok:true});
    }
    if(movementMatch&&req.method==='DELETE'){if(user.role!=='Admin')return send(res,403,{error:'Only administrators can delete file movement history.'});const result=await oracle.execute(`DELETE FROM FILE_TRACKING WHERE ID=:id`,{id:Number(movementMatch[1])});if(result.rowsAffected===0)return send(res,404,{error:'File movement was not found.'});return send(res,200,{ok:true});}
  }
  if (route === '/api/summary' && req.method==='GET') {
    const visible=recordsForUser(user,store.records); const computed=summarize(visible);
    return send(res,200,{...computed, snapshot:user.role==='Admin'?store.snapshot:null, departments:[...new Set(store.records.map(r=>r.department).filter(Boolean))].sort(), locations:[...new Set(store.records.map(r=>r.location).filter(Boolean))].sort()});
  }
  if (route === '/api/pending-pages' && req.method==='GET') {
    const mine = url.searchParams.get('scope') === 'mine';
    const pending = recordsForUser(user, store.records).filter(r => r.status === 'pending' && Number(r.pageCount) > 0 && (!mine || String(r.username || '').toLowerCase() === String(user.username || '').toLowerCase()));
    const byUser = new Map();
    for (const r of pending) {
      const key = `${r.username || 'unassigned'}|${r.department || 'N/A'}`;
      const row = byUser.get(key) || { pendingUserId: r.username || 'unassigned', pendingWithUser: r.username || 'Unassigned', departmentName: r.department || 'N/A', location: r.location || '—', pendingFilesCount: 0, assignedDate: r.date || '—', lastChangeDate: r.date || '—', daysPending: 1, totalPendingPageCount: 0 };
      row.pendingFilesCount += 1;
      row.totalPendingPageCount += Number(r.pageCount) || 0;
      byUser.set(key, row);
    }
    const rows = [...byUser.values()];
    return send(res, 200, { rows, totalUsers: rows.length, totalFiles: pending.length, totalPages: rows.reduce((s, x) => s + x.totalPendingPageCount, 0), scope: mine ? 'mine' : 'all', mvBacked: false, generatedAt: new Date().toISOString() });
  }
  if (route === '/api/pending-files' && req.method==='GET') {
    const mine = url.searchParams.get('scope') === 'mine';
    const includeZero = url.searchParams.get('includeZero') === '1';
    const base = recordsForUser(user, store.records).filter(r => r.status === 'pending' && (!mine || String(r.username || '').toLowerCase() === String(user.username || '').toLowerCase()));
    const withPages = base.filter(r => Number(r.pageCount) > 0);
    const selected = includeZero ? base : withPages;
    const files = selected.map(r => ({ mOid: r.id, fileName: r.subject, title: r.subject, folderName: r.folder || '—', documentDepartment: r.department || 'N/A', departmentName: r.department || 'N/A', pendingUserId: r.username, pendingWithUser: r.username || 'Unassigned', location: r.location || '—', assignedDate: r.date || '—', assignedDatetime: r.date || '—', daysPending: 1, pageCount: Number(r.pageCount) || 0, isMangaPrefix: true }));
    return send(res, 200, { files, totalFiles: files.length, withPagesCount: withPages.length, inCirculationTotal: base.length, totalPages: files.reduce((s, f) => s + f.pageCount, 0), scope: mine ? 'mine' : 'all', mvBacked: false, generatedAt: new Date().toISOString() });
  }
  if (route === '/api/archive-breakdown' && req.method==='GET') {
    const mine = url.searchParams.get('scope') === 'mine';
    const archived = recordsForUser(user, store.records).filter(r => r.status !== 'pending' && (!mine || String(r.username || '').toLowerCase() === String(user.username || '').toLowerCase()));
    const deptMap = new Map(), folderMap = new Map(), userMap = new Map();
    for (const r of archived) {
      const p = Number(r.pageCount) || 0;
      const d = deptMap.get(r.department || 'N/A') || { department: r.department || 'N/A', pages: 0, files: 0, folderCount: 0 };
      d.pages += p; d.files += 1; deptMap.set(d.department, d);
      const fk = `${r.department || 'N/A'}|||${r.folder || 'Unassigned'}`;
      const f = folderMap.get(fk) || { department: r.department || 'N/A', folder: r.folder || 'Unassigned', pages: 0, files: 0, firstDate: r.date || '—', lastDate: r.date || '—' };
      f.pages += p; f.files += 1; folderMap.set(fk, f);
      const u = userMap.get(r.username || 'Unassigned') || { username: r.username || 'Unassigned', department: r.department || '—', pages: 0, files: 0 };
      u.pages += p; u.files += 1; userMap.set(u.username, u);
    }
    return send(res, 200, { totalPages: archived.reduce((s, r) => s + (Number(r.pageCount) || 0), 0), totalFiles: archived.length, departmentCount: deptMap.size, folderCount: folderMap.size, userCount: userMap.size, byDepartment: [...deptMap.values()], byFolder: [...folderMap.values()], byUser: [...userMap.values()], scope: mine ? 'mine' : 'all', username: mine ? user.username : null, mvBacked: false, generatedAt: new Date().toISOString() });
  }
  if (route === '/api/records' && req.method==='GET') {
    const visible=recordsForUser(user,store.records).filter(r=>matchesFilters(r,Object.fromEntries(url.searchParams)));
    const page=Math.max(1,Number(url.searchParams.get('page'))||1), perPage=Math.min(100,Math.max(10,Number(url.searchParams.get('perPage'))||25)), start=(page-1)*perPage;
    return send(res,200,{records:visible.slice(start,start+perPage),total:visible.length,page,perPage});
  }
  if (route === '/api/records' && req.method==='POST') {
    const body=await parseBody(req); const rec=normalizeRecord(body,store.nextRecordId++); if (!rec.subject) return send(res,400,{error:'Subject is required.'}); if (user.role!=='Admin' && (rec.department!==user.department || (user.subDepartment && rec.subDepartment!==user.subDepartment))) return send(res,403,{error:'You can only add records for your assigned department.'}); store.records.unshift(rec); saveStore(); return send(res,201,{record:rec});
  }
  const recMatch=route.match(/^\/api\/records\/(\d+)$/);
  if (recMatch && req.method==='PUT') { const id=Number(recMatch[1]); const at=store.records.findIndex(r=>r.id===id); if(at<0)return send(res,404,{error:'Record not found.'}); const body=await parseBody(req); const updated=normalizeRecord({...store.records[at],...body},id); if(!updated.subject)return send(res,400,{error:'Subject is required.'}); if(user.role!=='Admin' && updated.department!==user.department)return send(res,403,{error:'You can only edit records for your assigned department.'}); store.records[at]=updated; saveStore(); return send(res,200,{record:updated}); }
  if (recMatch && req.method==='DELETE') { if(user.role!=='Admin')return send(res,403,{error:'Only administrators can delete archive records.'}); const id=Number(recMatch[1]); const at=store.records.findIndex(r=>r.id===id); if(at<0)return send(res,404,{error:'Record not found.'}); store.records.splice(at,1); saveStore(); return send(res,200,{ok:true}); }
  if (route==='/api/import/csv' && req.method==='POST') { if(user.role!=='Admin')return send(res,403,{error:'Only administrators can import records.'}); const body=await parseBody(req,16*1024*1024); const incoming=parseCsv(String(body.csv||'')); if(!incoming.length)return send(res,400,{error:'CSV has no data rows. Include a header row and at least one record.'}); const now=new Date().toISOString(); store.records=store.records.filter(r=>!r.isSample); for(const r of incoming){r.id=store.nextRecordId++;r.createdAt=now;} store.records=incoming.concat(store.records); store.snapshot=null; saveStore(); return send(res,201,{imported:incoming.length}); }
  if (route==='/api/users' && req.method==='GET') { if(user.role!=='Admin')return send(res,403,{error:'Only administrators can manage users.'}); return send(res,200,{users:store.users.map(safeUser)}); }
  if (route==='/api/users' && req.method==='POST') { if(user.role!=='Admin')return send(res,403,{error:'Only administrators can manage users.'}); const b=await parseBody(req); const username=clean(b.username,150).toLowerCase(); if(!/^[a-z0-9._-]{2,150}$/.test(username))return send(res,400,{error:'Username must use letters, numbers, dot, underscore or dash.'}); if(store.users.some(u=>u.username===username))return send(res,409,{error:'That username already exists.'}); if(String(b.password||'').length<8)return send(res,400,{error:'Password must be at least 8 characters.'}); const u={id:store.nextUserId++,username,name:clean(b.name,200)||username,role:b.role==='Admin'?'Admin':'User',department:clean(b.department,200),subDepartment:clean(b.subDepartment,200),location:clean(b.location,300),passwordHash:passwordHash(String(b.password))}; store.users.push(u); saveStore(); return send(res,201,{user:safeUser(u)}); }
  const userMatch=route.match(/^\/api\/users\/(\d+)$/);
  if(userMatch && req.method==='PUT'){if(user.role!=='Admin')return send(res,403,{error:'Only administrators can manage users.'});const id=Number(userMatch[1]),at=store.users.findIndex(u=>u.id===id);if(at<0)return send(res,404,{error:'User not found.'});const b=await parseBody(req),old=store.users[at];if(old.id===user.id&&b.role!=='Admin')return send(res,400,{error:'You cannot remove your own administrator access.'});const username=clean(b.username??old.username,150).toLowerCase();if(store.users.some(u=>u.username===username&&u.id!==id))return send(res,409,{error:'That username already exists.'});const next={...old,username,name:clean(b.name??old.name,200),role:b.role==='Admin'?'Admin':'User',department:clean(b.department??old.department,200),subDepartment:clean(b.subDepartment??old.subDepartment,200),location:clean(b.location??old.location,300)};if(b.password) {if(String(b.password).length<8)return send(res,400,{error:'Password must be at least 8 characters.'});next.passwordHash=passwordHash(String(b.password));}store.users[at]=next;saveStore();return send(res,200,{user:safeUser(next)});}
  if(userMatch&&req.method==='DELETE'){if(user.role!=='Admin')return send(res,403,{error:'Only administrators can manage users.'});const id=Number(userMatch[1]);if(id===user.id)return send(res,400,{error:'You cannot delete the account you are using.'});const at=store.users.findIndex(u=>u.id===id);if(at<0)return send(res,404,{error:'User not found.'});store.users.splice(at,1);saveStore();return send(res,200,{ok:true});}
  if(route==='/api/movements'&&req.method==='GET'){const ids=new Set(recordsForUser(user,store.records).map(r=>r.id));return send(res,200,{movements:store.movements.filter(m=>ids.has(m.recordId)||user.role==='Admin').slice(0,200)});}
  if(route==='/api/movements'&&req.method==='POST'){const b=await parseBody(req);const record=store.records.find(r=>r.id===Number(b.recordId));if(!record)return send(res,404,{error:'Select an archive record first.'});if(user.role!=='Admin'&&record.department!==user.department)return send(res,403,{error:'This record belongs to another department.'});const action=b.action==='IN'?'IN':'OUT';if(action==='OUT'&&record.status==='pending')return send(res,400,{error:'A pending, unarchived record cannot be checked out.'});const movement={id:store.nextMovementId++,recordId:record.id,fileName:record.subject,username:user.username,userName:user.name,action,time:clean(b.time,40)||new Date().toISOString(),handover:clean(b.handover,200),pageCount:Number(b.pageCount)||record.pageCount,remarks:clean(b.remarks,1000)};store.movements.unshift(movement);saveStore();return send(res,201,{movement});}
  if(route==='/api/account/password'&&req.method==='POST'){if(oracle.enabled())return send(res,403,{error:'Your password is managed by company LDAP.'});const b=await parseBody(req);if(!passwordMatches(String(b.currentPassword||''),user.passwordHash))return send(res,400,{error:'Current password is incorrect.'});if(String(b.newPassword||'').length<8)return send(res,400,{error:'New password must be at least 8 characters.'});user.passwordHash=passwordHash(String(b.newPassword));saveStore();return send(res,200,{ok:true});}
  return send(res,404,{error:'API route not found.'});
}
function normalizeRecord(b,id) { return { id, subject:clean(b.subject,1000), date:clean(b.date,40), folder:clean(b.folder,300), from:clean(b.from,500), pageCount:Math.max(0,Number(b.pageCount)||0), department:clean(b.department,200)||'N/A', subDepartment:clean(b.subDepartment,200), location:clean(b.location,300), username:clean(b.username,150), section:clean(b.section||b.subDepartment,200), status:b.status==='pending'?'pending':'archived', reference:clean(b.reference,150), createdAt:b.createdAt||new Date().toISOString() }; }

let httpsActive = false;
async function handleRequest(req, res) {
  if (httpsActive && !req.socket?.encrypted) {
    const hostHeader = String(req.headers.host || '').split(':')[0].toLowerCase();
    if (APP_HOSTNAME && hostHeader === APP_HOSTNAME.toLowerCase()) {
      res.writeHead(301, { Location: `https://${APP_HOSTNAME}${req.url || '/'}` });
      res.end();
      return;
    }
  }
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/')) { try { await api(req,res,url); } catch(e) { if(!res.headersSent){const oracleError=/^(?:ORA|NJS|DPI|SP2)-\d{4,5}\b|^(?:Oracle|TNS_ADMIN|SQL\*Plus)\b/.test(String(e.message||''));send(res,e.status||500,{error:e.status?e.message:oracleError?e.message:'The server could not complete the request.'});} else res.destroy(); if(!e.status){const msg=String(e.message||''); if(/^(?:ORA|NJS|DPI|SP2)-\d{4,5}\b|^(?:Oracle|TNS_ADMIN|SQL\*Plus)\b/.test(msg)) console.warn(`[oracle] ${msg}`); else console.error(e);} } return; }
  let file; try { file=path.resolve(PUBLIC,url.pathname==='/'?'index.html':`.${decodeURIComponent(url.pathname)}`); } catch { res.writeHead(400);res.end('Bad request');return; }
  const relative=path.relative(PUBLIC,file); if(relative.startsWith('..')||path.isAbsolute(relative)){res.writeHead(403);res.end('Forbidden');return;}
  fs.readFile(file,(err,data)=>{if(err){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found');return;}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'});res.end(data);});
}

const server = http.createServer(handleRequest);

function loadTlsOptions() {
  try {
    if (SSL_CERT_PATH && SSL_KEY_PATH && fs.existsSync(SSL_CERT_PATH) && fs.existsSync(SSL_KEY_PATH)) {
      return { cert: fs.readFileSync(SSL_CERT_PATH), key: fs.readFileSync(SSL_KEY_PATH) };
    }
    if (SSL_PFX_PATH && fs.existsSync(SSL_PFX_PATH)) {
      return { pfx: fs.readFileSync(SSL_PFX_PATH), passphrase: SSL_PFX_PASSPHRASE };
    }
  } catch (e) {
    console.warn('[https] Could not load TLS certificate:', e.message);
  }
  return null;
}

function lanUrls(port) {
  const urls = [`http://localhost:${port}`];
  if (APP_HOSTNAME) urls.push(`${httpsActive ? 'https' : 'http'}://${APP_HOSTNAME}`);
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const addr of list || []) {
      if (addr.family === 'IPv4' && !addr.internal && !addr.address.startsWith('169.254.')) {
        urls.push(`http://${addr.address}:${port}`);
      }
    }
  }
  return urls;
}

const tlsOpts = HTTPS_ENABLED ? loadTlsOptions() : null;
if (tlsOpts) {
  try {
    const httpsServer = https.createServer(tlsOpts, handleRequest);
    httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => {
      httpsActive = true;
      console.log(`Manga Archive HTTPS is listening on port ${HTTPS_PORT} -> https://${APP_HOSTNAME}`);
    });
    httpsServer.on('error', err => console.warn('[https] HTTPS listener error:', err.message));
  } catch (e) {
    console.warn('[https] Could not start HTTPS server:', e.message);
  }
}

process.on('unhandledRejection', err => {
  console.warn('[server] Unhandled promise rejection (kept alive):', err && err.message ? err.message : err);
});
process.on('uncaughtException', err => {
  console.warn('[server] Uncaught exception (kept alive):', err && err.message ? err.message : err);
});
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

server.listen(PORT,'0.0.0.0',()=>{
  console.log(`Manga Archive is listening on port ${PORT} (all network interfaces)`);
  for (const u of lanUrls(PORT)) console.log(`  -> ${u}`);
  if (oracle.enabled()) {
    oracle.warmPool().then(() => loginAudit.init()).catch(() => {});
    const sysAdmin = { role: 'Admin', username: 'admin', department: '', subDepartment: '' };
    fastSummary.startCron([
      () => liveRecords(sysAdmin, { page: '1', perPage: '10' }),
      () => liveRecords(sysAdmin, { page: '1', perPage: '25' }),
      () => fastSummary.swr('oracle:data-status', 60 * 1000, () => oracle.status())
    ]);
  }
});
