'use strict';

const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

// Read project-local settings without adding a dotenv dependency. Keep secrets in .env.
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !Object.hasOwn(process.env, m[1])) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
}

const enabled = () => /^(true|1|yes)$/i.test(process.env.ORACLE_ENABLED || '');
let driver;
let driverChecked = false;
let poolPromise;
let driverBlockedUntil = 0;   // when the Node driver fails at driver level we use SQL*Plus for a while

function configProblem() {
  const required = ['ORACLE_USER', 'ORACLE_PASSWORD', 'ORACLE_CONNECT_STRING'];
  const missing = required.filter(k => !process.env[k]);
  if (missing.length) return `Oracle mode is enabled, but these .env values are missing: ${missing.join(', ')}`;
  if (/^(your_|replace_|placeholder|change_me)/i.test(process.env.ORACLE_PASSWORD || '')) {
    return 'ORACLE_PASSWORD is still a placeholder. Set the DATACENT Oracle database password in .env; this is not the employee LDAP password.';
  }
  if (/^(your_|replace_|placeholder|change_me)/i.test(process.env.ORACLE_CONNECT_STRING || '')) {
    return 'ORACLE_CONNECT_STRING is still a placeholder. Set the company Oracle service name in .env.';
  }
  return null;
}

// TNS_ADMIN is only used when the folder really exists on this machine, so the
// same .env also works on another PC where the client sits in a different place.
function tnsDirectory() {
  const dir = process.env.TNS_ADMIN;
  return dir && fs.existsSync(dir) ? dir : null;
}

// Remember the last failure for a short while so an unreachable database does not
// make every page wait for a fresh (slow) connection attempt.
const FAILURE_COOLDOWN = Math.max(0, Number(process.env.ORACLE_RETRY_AFTER || 10)) * 1000;
let lastFailure = { at: 0, message: '' };

function friendlyMessage(message) {
  const text = String(message || '').trim();
  if (/Hint:/.test(text)) return text;
  if (/ORA-12170|ORA-12545|ORA-12543|ORA-12535|timed out after/i.test(text)) {
    return `${text} Hint: the Oracle server cannot be reached from this computer. Connect the company network (Ethernet/VPN) and reload.`;
  }
  if (/ORA-12541|ORA-12514/i.test(text)) {
    return `${text} Hint: no listener/service at the APEXDB host:port. Check TNS_ADMIN and the APEXDB entry in tnsnames.ora.`;
  }
  if (/ORA-12154/i.test(text)) {
    return `${text} Hint: the APEXDB alias could not be resolved. Point TNS_ADMIN at the folder that contains tnsnames.ora.`;
  }
  if (/ORA-01017|ORA-28000|ORA-28001/i.test(text)) {
    return `${text} Hint: the login was rejected. Check ORACLE_USER and ORACLE_PASSWORD in .env (currently ${process.env.ORACLE_USER || 'unset'}).`;
  }
  if (/could not run|was not found|driver is not installed/i.test(text)) {
    return `${text} Hint: check ORACLE_SQLPLUS_PATH and TNS_ADMIN in .env.`;
  }
  return text;
}

function forgetFailure() { lastFailure = { at: 0, message: '' }; }

// Read HOST/PORT for a TNS alias straight from tnsnames.ora, then test the TCP port.
// This fails in ~3 seconds instead of waiting for SQL*Plus to time out (25s+).
function resolvedConnectString() { const raw = String(process.env.ORACLE_CONNECT_STRING || '').trim(); return (!tnsDirectory() && /^APEXDB_PROD$/i.test(raw)) ? '172.22.24.127:1521/APEXDB' : raw; }
function tnsTarget(alias) {
  const direct = String(alias || '').match(/^([A-Za-z0-9.-]+):(\d+)\/[^/\s]+$/);
  if (direct) return { host: direct[1], port: Number(direct[2]) };
  const tnsDir = tnsDirectory();
  if (!tnsDir || !alias || /[:/\\]/.test(alias)) return null;
  const file = path.join(tnsDir, 'tnsnames.ora');
  if (!fs.existsSync(file)) return null;
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return null; }
  const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const entry = new RegExp(`(?:^|\\n)\\s*${escaped}\\s*=`, 'i').exec(text);
  if (!entry) return null;
  const block = text.slice(entry.index + entry[0].length);
  const nextEntry = /\n\s*[A-Za-z0-9_.$#]+\s*=/.exec(block);
  const body = nextEntry ? block.slice(0, nextEntry.index) : block;
  const host = /HOST\s*=\s*([^\s)]+)/i.exec(body);
  const port = /PORT\s*=\s*(\d+)/i.exec(body);
  return host ? { host: host[1], port: Number(port ? port[1] : 1521) } : null;
}

function tcpReachable(target, timeout = Number(process.env.ORACLE_PROBE_TIMEOUT || 3) * 1000) {
  return new Promise(resolve => {
    let settled = false;
    const finish = ok => { if (settled) return; settled = true; socket.destroy(); resolve(ok); };
    const socket = net.connect({ host: target.host, port: target.port });
    socket.setTimeout(timeout);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

let reachabilityCache={key:'',okUntil:0,promise:null};
async function ensureReachable() {
  const target = tnsTarget(resolvedConnectString());
  if (!target) return;
  const key=`${target.host}:${target.port}`;
  if(reachabilityCache.key===key&&reachabilityCache.okUntil>Date.now())return;
  if(reachabilityCache.key!==key)reachabilityCache={key,okUntil:0,promise:null};
  if(!reachabilityCache.promise)reachabilityCache.promise=tcpReachable(target).then(ok=>{reachabilityCache.promise=null;if(ok){reachabilityCache.okUntil=Date.now()+10000;return true;}return false;}).catch(()=>{reachabilityCache.promise=null;return false;});
  if(await reachabilityCache.promise)return;
  throw new Error(`ORA-12170: TNS:Connect timeout occurred - ${target.host}:${target.port} (${process.env.ORACLE_CONNECT_STRING}) is not reachable from this computer. Hint: connect the company network (Ethernet/VPN) and reload.`);
}

async function guarded(run) {
  if (lastFailure.message && Date.now() - lastFailure.at < FAILURE_COOLDOWN) {
    // If the network came back, recover immediately instead of waiting for the cooldown.
    const target = tnsTarget(resolvedConnectString());
    if (!target || !(await tcpReachable(target))) throw new Error(lastFailure.message);
    forgetFailure();
  }
  try {
    const result = await run();
    forgetFailure();
    return result;
  } catch (err) {
    const message = friendlyMessage(err && err.message);
    // Only engage global cooldown when APEXDB host/port itself is unreachable — never on DB-link or single-socket blips.
    if (/ORA-12170|ORA-12545|ORA-12541|ORA-12514|ECONNREFUSED|ENOTFOUND|not reachable/i.test(message)) {
      lastFailure = { at: Date.now(), message };
    }
    const wrapped = new Error(message);
    if (err && err.status) wrapped.status = err.status;
    throw wrapped;
  }
}

async function getPool() {
  const problem = configProblem();
  if (problem) throw new Error(problem);
  if (!poolPromise) {
    poolPromise = (async () => {
      try { driver = require('oracledb'); }
      catch { throw new Error('Oracle driver is not installed. Run npm install in the MangaArchive folder.'); }
      const configDir = tnsDirectory();
      const opts = {
        user: process.env.ORACLE_USER,
        password: process.env.ORACLE_PASSWORD,
        connectString: resolvedConnectString(),
        poolMin: 1,
        poolMax: Number(process.env.ORACLE_POOL_MAX || 10),
        poolIncrement: 1,
        poolTimeout: 120,
        poolPingInterval: 30,
        queueTimeout: 60000,
        connectTimeout: 15,
        transportConnectTimeout: 10,
        expireTime: 2,
        stmtCacheSize: 40,
        ...(configDir ? { configDir } : {})
      };
      return driver.createPool(opts);
    })().catch(err => { poolPromise = null; throw err; });
  }
  return poolPromise;
}

function hasNodeDriver() {
  if (Date.now() < driverBlockedUntil) return false;
  if (!driverChecked) {
    driverChecked = true;
    try { driver = require('oracledb'); } catch { driver = null; }
  }
  return !!driver;
}

function sqlplusExecutable() {
  const configDir = tnsDirectory();
  const candidates = [
    process.env.ORACLE_SQLPLUS_PATH,
    configDir && path.resolve(configDir, '..', '..', 'sqlplus.exe'),
    configDir && path.resolve(configDir, '..', '..', 'sqlplus'),
    'sqlplus.exe',
    'sqlplus'
  ].filter(Boolean);
  return candidates.find(candidate => path.isAbsolute(candidate) ? fs.existsSync(candidate) : true);
}

function csvRows(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); if (row.some(value => value !== '')) rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); if (row.some(value => value !== '')) rows.push(row); }
  return rows;
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (value instanceof Date) {
    const stamp = value.toISOString().slice(0, 19).replace('T', ' ');
    return `TO_DATE('${stamp}', 'YYYY-MM-DD HH24:MI:SS')`;
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

function bindSql(sql, binds) {
  let result = '', quoted = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && quoted && sql[i + 1] === "'") { result += "''"; i++; continue; }
    if (ch === "'") { quoted = !quoted; result += ch; continue; }
    if (!quoted && ch === ':' && /[A-Za-z_]/.test(sql[i + 1] || '')) {
      let end = i + 2;
      while (/[A-Za-z0-9_$#]/.test(sql[end] || '')) end++;
      const name = sql.slice(i + 1, end);
      if (!Object.hasOwn(binds, name)) throw new Error(`Missing SQL bind value: ${name}`);
      result += sqlLiteral(binds[name]); i = end - 1; continue;
    }
    result += ch;
  }
  return result;
}

function runSqlPlus(sql, binds, maxRows, returnRows, booleanOutput = false) {
  const executable = sqlplusExecutable();
  if (!executable) throw new Error('Oracle Node driver is not installed and SQL*Plus was not found. Install the Oracle driver or configure ORACLE_SQLPLUS_PATH.');
  const configProblemText = configProblem();
  if (configProblemText) throw new Error(configProblemText);
  const password = process.env.ORACLE_PASSWORD.replace(/"/g, '""');
  const statement = bindSql(sql.trim().replace(/;\s*$/, ''), binds || {});
  const limited = booleanOutput
    ? `${statement};\n/`
    : returnRows && Number.isFinite(Number(maxRows))
      ? `SELECT * FROM (${statement}) WHERE ROWNUM <= ${Math.max(1, Math.floor(Number(maxRows)))};`
      : `${statement};`;
  const script = [
    'set echo off verify off feedback off pagesize 0 linesize 32767 trimspool on define off',
    returnRows ? 'set markup csv on delimiter , quote on' : 'set markup csv off',
    ...(booleanOutput ? ['set serveroutput on size 1000000'] : []),
    `connect ${process.env.ORACLE_USER}/"${password}"@${process.env.ORACLE_CONNECT_STRING}`,
    "ALTER SESSION SET NLS_DATE_FORMAT='YYYY-MM-DD HH24:MI:SS';",
    "ALTER SESSION SET NLS_TIMESTAMP_FORMAT='YYYY-MM-DD HH24:MI:SS.FF';",
    limited,
    ...(returnRows ? [] : ['commit;']),
    'exit'
  ].join('\n') + '\n';
  const tnsEnv = tnsDirectory();
  const env = { ...process.env, ...(tnsEnv ? { TNS_ADMIN: tnsEnv } : {}) };
  const exeDir = path.isAbsolute(executable) ? path.dirname(executable) : null;
  if (exeDir) env.PATH = `${exeDir}${path.delimiter}${env.PATH || ''}`;
  if (!env.NLS_LANG) env.NLS_LANG = 'AMERICAN_AMERICA.AL32UTF8';
  return new Promise((resolve, reject) => {
    let child, stdout = '', stderr = '', timedOut = false;
    try {
      child = spawn(executable, ['-L', '-S', '/nolog'], { env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (err) { reject(new Error(`SQL*Plus could not run: ${err.message}`)); return; }
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, Math.max(5, Number(process.env.ORACLE_QUERY_TIMEOUT || 60)) * 1000);
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => { stdout += chunk; if (stdout.length > 32 * 1024 * 1024) child.kill(); });
    child.stderr.on('data', chunk => { stderr += chunk; if (stderr.length > 32 * 1024 * 1024) child.kill(); });
    child.on('error', err => { clearTimeout(timer); reject(new Error(`SQL*Plus could not run: ${err.message}`)); });
    child.on('close', code => {
      clearTimeout(timer);
      const output = `${stdout}\n${stderr}`;
      if (timedOut) { reject(new Error(`Oracle query timed out after ${Math.max(5, Number(process.env.ORACLE_QUERY_TIMEOUT || 60))} seconds.`)); return; }
      if (/\b(?:ORA|SP2)-\d{4,5}\b/.test(output)) {
        const details = output.split(/\r?\n/).filter(line => /\b(?:ORA|SP2)-\d{4,5}\b/.test(line)).join(' ');
        reject(new Error(details || `SQL*Plus exited with code ${code}.`)); return;
      }
      if (code !== 0) { reject(new Error(`SQL*Plus exited with code ${code}.`)); return; }
      if (booleanOutput) {
        const match = /MANGA_LDAP_RESULT=(1|0)/.exec(output);
        if (!match) { reject(new Error('DATACENT.AUTHENTICATE_LDAP_AD did not return an authentication result.')); return; }
        resolve(match[1] === '1'); return;
      }
      if (!returnRows) { resolve({ rowsAffected: 1 }); return; }
      const rows = csvRows(output);
      if (!rows.length) { resolve([]); return; }
      const headers = rows.shift().map(header => header.trim().replace(/^"|"$/g, ''));
      resolve(rows.map(values => Object.fromEntries(headers.map((header, i) => [header, values[i] ?? null]))));
    });
    child.stdin.end(script, 'utf8');
  });
}

function isDriverLevelError(err) { return /^(DPI-1047|Cannot find module)/i.test(String((err && err.message) || '')); }
function isTransientConnectionError(err) {
  return /\b(NJS-500|NJS-503|NJS-521|NJS-003|NJS-065|NJS-123|NJS-510|DPI-1010|DPI-1067|DPI-1080|ORA-03113|ORA-03114|ORA-03135|ORA-01012|ORA-02396|ORA-12570|ORA-12571|ECONNRESET|ETIMEDOUT|EPIPE)\b/i.test(String((err && err.message) || ''));
}
async function resetPool() {
  const prev = poolPromise;
  poolPromise = null;
  if (prev) {
    try { const p = await prev; await p.close(0); } catch {}
  }
}
const CALL_TIMEOUT_MS = Math.max(5000, Number(process.env.ORACLE_CALL_TIMEOUT_MS || 25000));
const LDAP_TIMEOUT_MS = Math.max(15000, Number(process.env.ORACLE_LDAP_TIMEOUT_MS || 45000));
async function withPoolRetry(fn, timeoutMs = CALL_TIMEOUT_MS) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    let connection;
    let gotConnection = false;
    try {
      const pool = await getPool();
      connection = await pool.getConnection();
      gotConnection = true;
      connection.callTimeout = timeoutMs;
      return await fn(connection);
    } catch (err) {
      const transient = isTransientConnectionError(err);
      if (connection) {
        try { await connection.close({ drop: transient }); } catch {}
        connection = null;
      }
      if (attempt < 3 && transient) {
        console.warn('[oracle] Transient connection drop (' + String(err.message).split('\n')[0] + ') — dropping stale socket and retrying (' + attempt + '/2)...');
        // Only reset the whole pool if getting a connection itself failed or pool is closing
        if (!gotConnection || /NJS-065|NJS-047/i.test(String(err.message || ''))) {
          await resetPool();
        }
        continue;
      }
      throw err;
    } finally {
      if (connection) { try { await connection.close(); } catch {} }
    }
  }
}
function fallBackToSqlPlus(err) {
  driverBlockedUntil = Date.now() + 10 * 60 * 1000;
  poolPromise = null;
  console.warn('[oracle] Node driver could not be used (' + String(err.message).split('\n')[0] + ') - using SQL*Plus for the next 10 minutes.');
}
async function queryImpl(sql, binds = {}, maxRows = 10000) {
  if (!hasNodeDriver()) return runSqlPlus(sql, binds, maxRows, true);
  try {
    return await withPoolRetry(async connection => {
      const result = await connection.execute(sql, binds, { outFormat: driver.OUT_FORMAT_OBJECT, maxRows });
      return result.rows || [];
    });
  } catch (err) {
    if (!isDriverLevelError(err)) throw err;
    fallBackToSqlPlus(err);
    return runSqlPlus(sql, binds, maxRows, true);
  }
}

async function executeImpl(sql, binds = {}) {
  if (!hasNodeDriver()) {
    const result = runSqlPlus(sql, binds, 1, false);
    return result;
  }
  return withPoolRetry(connection => connection.execute(sql, binds, { autoCommit: true }));
}


async function authenticateLdapImpl(username, password) {
  const block = `DECLARE
  l_authenticated BOOLEAN;
BEGIN
  l_authenticated := DATACENT.AUTHENTICATE_LDAP_AD(p_username => :username, p_password => :password);
  IF l_authenticated THEN :result := 1; ELSE :result := 0; END IF;
END;`;
  if (!hasNodeDriver()) return runSqlPlus(block.replace('IF l_authenticated THEN :result := 1; ELSE :result := 0; END IF;', "IF l_authenticated THEN DBMS_OUTPUT.PUT_LINE('MANGA_LDAP_RESULT=1'); ELSE DBMS_OUTPUT.PUT_LINE('MANGA_LDAP_RESULT=0'); END IF;"), { username, password }, 1, false, true);
  return withPoolRetry(async connection => {
    const result = await connection.execute(block, {
      username,
      password,
      result: { dir: driver.BIND_OUT, type: driver.NUMBER }
    });
    return Number(result.outBinds?.result) === 1;
  }, LDAP_TIMEOUT_MS);
}

const authenticateLdap = (username, password) => guarded(async () => {
  await ensureReachable();
  return authenticateLdapImpl(String(username || ''), String(password || ''));
});

const query = (sql, binds = {}, maxRows = 10000) => guarded(async () => { await ensureReachable(); return queryImpl(sql, binds, maxRows); });
const execute = (sql, binds = {}) => guarded(async () => { await ensureReachable(); return executeImpl(sql, binds); });

async function status() {
  if (!enabled()) return { configured:false, connected:false, source:'Local sample data', message:'Set ORACLE_ENABLED=true in .env to use DATACENT and its Oracle database links.' };
  const problem = configProblem();
  if (problem) return { configured:false, connected:false, source:'Oracle', message:problem };
  try {
    const session = (await query(`SELECT USER AS DB_USER, SYS_CONTEXT('USERENV','SERVICE_NAME') AS SERVICE_NAME FROM DUAL`, {}, 1))[0];
    const probes = Object.entries({
      easyarc: 'SELECT 1 AS OK FROM MA_STORE_SAYYAB_DB_PROD_SA_9@EASYARCPROD_DB WHERE ROWNUM = 1',
      doc14: 'SELECT 1 AS OK FROM DOC14@EASYARCPROD_DB WHERE ROWNUM = 1',
      doc5: 'SELECT 1 AS OK FROM DLCFILE@DOC5PROD_DB WHERE ROWNUM = 1'
    }).map(async ([name, sql]) => {
      try { await query(sql, {}, 1); return [name, true]; }
      catch (err) { return [name, false, err.message]; }
    });
    const links = {};
    for (const [name, ok, error] of await Promise.all(probes)) { links[name] = ok; if (error) links[`${name}Error`] = error; }
    return { configured:true, connected:true, source:'Oracle live data', user:session.DB_USER, service:session.SERVICE_NAME, links };
  } catch (err) {
    return { configured:true, connected:false, source:'Oracle', message:friendlyMessage(err && err.message) };
  }
}

async function close() { if (poolPromise) { const pool = await poolPromise; await pool.close(5); poolPromise = null; } }
async function warmPool() {
  if (!enabled() || !hasNodeDriver()) return false;
  try {
    await ensureReachable();
    await getPool();
    return true;
  } catch {
    return false;
  }
}

module.exports = { enabled, query, execute, authenticateLdap, status, warmPool, close };
