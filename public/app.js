const app = document.querySelector('#app');
const state = {
  user: null,
  csrf: null,
  page: 'reports',
  records: [],
  filtered: [],
  users: [],
  movements: [],
  movementSupportsRemarks: true,
  summary: null,
  departmentSummary: null,
  pendingUsers: null,
  pendingUsersFetched: 0,
  pendingFiles: null,
  pendingFilesFetched: 0,
  pendingFilesFilter: 'all',
  pendingFilesSearch: '',
  pendingFilesDept: '',
  pendingFilesUser: '',
  pendingPagesSearch: '',
  pendingPagesDept: '',
  archiveBreakdown: null,
  archiveBreakdownFetched: 0,
  archiveTab: 'dept',
  archiveSearch: '',
  cronStatus: null,
  summaryDetailed: false,
  dataStatus: null,
  live: false,
  summaryFetched: 0,
  hasMore: false,
  filters: {},
  currentPage: 1,
  perPage: 10,
  recordsSnapshot: false,
  movementEditId: null,
  authMode: 'local',
  sessionEpoch: 0,
  tour: null
};

const ICONS = {
  dash: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  records: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6',
  report: 'M3 3v18h18M7 15l4-5 3 3 5-7',
  move: 'M7 7h13l-3-3M17 17H4l3 3',
  users: 'M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-4-5.6',
  dept: 'M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
  flow: 'M6 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM9 6h4a4 4 0 0 1 4 4v5',
  menu: 'M4 6h16M4 12h16M4 18h10',
  chev: 'M6 9l6 6 6-6',
  palette: 'M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.3-.5-.8-.5-1.2 0-1.1.9-2 2-2h2.3A3.7 3.7 0 0 0 21 10.8C21 6.5 17 3 12 3zM7.5 12h.01M9.5 8h.01M14.5 8h.01',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  doc: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 14l2 2 4-4',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  x: 'M6 6l12 12M18 6L6 18',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  user: 'M20 21a8 8 0 0 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeoff: 'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.7M6.6 6.6A17 17 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2',
  check: 'M5 12l5 5 9-10',
  download: 'M12 3v12m0 0l-4-4m4 4l4-4M4 21h16',
  upload: 'M12 15V3m0 0l-4 4m4-4l4 4M4 21h16',
  plus: 'M12 5v14M5 12h14',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  arrowL: 'M19 12H5m0 0l6-6m-6 6l6 6',
  arrowR: 'M5 12h14m0 0l-6-6m6 6l-6 6',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  tour: 'M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8l-6.2 4.5 2.4-7.4L2 9.4h7.6z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4',
  print: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z'
};
const ic = (k, size = 20) => `<svg width="${size}" height="${size}" class="ico ico-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[k] || ''}"/></svg>`;
const BTN_ICONS = {
  'export-csv': 'download',
  'import-csv': 'upload',
  'new-record': 'plus',
  'new-user': 'plus',
  'refresh': 'refresh',
  'cron-refresh': 'refresh',
  'apply-filters': 'search',
  'clear-filters': 'x',
  'page-prev': 'arrowL',
  'page-next': 'arrowR',
  'logout': 'logout',
  'edit-record': 'edit',
  'edit-user': 'edit',
  'edit-movement': 'edit',
  'delete-record': 'trash',
  'delete-user': 'trash',
  'delete-movement': 'trash',
  'cancel-movement': 'x',
  'movement-update-list': 'refresh'
};
function decorateButtons(root = document) {
  root.querySelectorAll('button[data-action]').forEach(b => {
    const k = BTN_ICONS[b.dataset.action];
    if (!k || b.querySelector('.ico') || b.classList.contains('close-button')) return;
    const name = b.textContent.replace(/[←→＋+↻]/g, '').trim();
    b.textContent = name;
    b.classList.add('has-ico');
    b.insertAdjacentHTML(k === 'arrowR' ? 'beforeend' : 'afterbegin', ic(k, 16));
  });
}

const nav = [
  ['reports', 'report', 'Progress Report'],
  ['home', 'dash', 'Dashboard'],
  ['records', 'records', 'Manga_All_Record'],
  ['search', 'search', 'Extended Search'],
  ['movements', 'move', 'File In And Out'],
  ['department', 'dept', 'Department Wise Record'],
  ['workflow', 'flow', 'Workflow Designer'],
  ['users', 'users', 'User Management'],
  ['login-logs', 'shield', 'User Login Log']
];
const SUB_PAGES = {
  'pending-pages': ['report', 'Pending Pages (User Summary)', 'Operations'],
  'pending-files': ['folder', 'Pending Files (Detail List)', 'Operations'],
  'archived-pages': ['doc', 'Total Archived Pages Breakdown', 'Operations']
};
const NAVG = [
  ['Main', ['reports', 'home', 'records', 'search']],
  ['Operations', ['movements', 'department', 'workflow']],
  ['Administration', ['users', 'login-logs']]
];
const navAllowed = k => {
  if (!state.user) return false;
  if (k === 'login-logs') return state.user.role === 'Admin';
  if (['pending-pages', 'pending-files', 'archived-pages'].includes(k)) {
    return state.user.role === 'Admin' || state.user.rights?.reports !== 'none' || state.user.rights?.department !== 'none';
  }
  const r = state.user.rights;
  if (r && Object.prototype.hasOwnProperty.call(r, k)) return r[k] !== 'none';
  return state.user.role === 'Admin' || ['records', 'department', 'search'].includes(k);
};
try {
  document.documentElement.dataset.theme = localStorage.getItem('manga-theme') || 'navy';
  state.collapsed = localStorage.getItem('manga-collapsed') === '1';
} catch {}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('en-US');
const dateFmt = s => {
  if (!s) return '—';
  const d = new Date(`${s}T00:00:00`);
  return isNaN(d) ? esc(s) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
};
const timeAgo = iso => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  const sec = Math.max(0, Math.round((Date.now() - d.getTime()) / 1000));
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

async function request(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (method !== 'GET' && state.csrf) headers['X-CSRF-Token'] = state.csrf;
  const maxAttempts = method === 'GET' ? 3 : 1;
  const timeoutMs = url === '/api/login' ? 60000 : 30000;
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const r = await fetch(url, { ...options, headers, credentials: 'same-origin', ...(ctrl ? { signal: ctrl.signal } : {}) });
      if (timer) clearTimeout(timer);
      const data = await r.json().catch(() => ({}));
      if (r.status === 401 && url !== '/api/login' && url !== '/api/session') {
        state.user = null;
        state.csrf = null;
        render();
        throw new Error(data.error || 'Your session has ended. Please sign in again.');
      }
      if (!r.ok) {
        if (attempt < maxAttempts && (r.status === 502 || r.status === 503 || r.status === 504)) {
          await new Promise(res => setTimeout(res, 700));
          continue;
        }
        throw new Error(data.error || `Request failed (${r.status})`);
      }
      return data;
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastErr = err?.name === 'AbortError' ? new Error('Server took too long to respond. Please try again.') : err;
      if (attempt < maxAttempts && (err?.name === 'AbortError' || err instanceof TypeError)) {
        await new Promise(res => setTimeout(res, 700));
        continue;
      }
      throw lastErr;
    }
  }
  throw lastErr;
}
function toast(message, error = false) {
  const el = document.querySelector('#toast');
  el.textContent = message;
  el.className = `toast show${error ? ' error' : ''}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.className = 'toast', 3200);
}

function hydrateFromCached(cached) {
  if (!cached) return;
  if (cached.records && Array.isArray(cached.records.records)) {
    state.records = cached.records.records;
    state.filtered = state.records;
    state.recordTotal = cached.records.total;
    state.hasMore = !!cached.records.hasMore;
    state.recordsStale = true;
    state.recordsCachedAt = cached.recordsSavedAt || '';
    state.recordsSnapshot = true;
  }
  if (cached.summary) {
    state.summary = { ...cached.summary };
    if (cached.summary.archivedPages !== undefined) {
      Object.assign(state.summary, { _archive: true, _pending: true });
      if (Array.isArray(cached.summary.byScanUserDate)) state.summary._scan = true;
    }
    state.summaryFetched = Date.now() - 45000;
    state.partsAt = Date.now() - 20000;
  }
  if (cached.pendingUsers) {
    state.pendingUsers = cached.pendingUsers;
    state.pendingUsersFetched = Date.now() - 45000;
  }
  if (cached.pendingFiles) {
    state.pendingFiles = cached.pendingFiles;
    state.pendingFilesFetched = Date.now() - 45000;
  }
  if (cached.archiveBreakdown) {
    state.archiveBreakdown = cached.archiveBreakdown;
    state.archiveBreakdownFetched = Date.now() - 45000;
  }
}

function resetUserView(user = null) {
  state.sessionEpoch = (state.sessionEpoch || 0) + 1;
  state.chat = null;
  state.tour = null;
  document.querySelector('#tour-overlay')?.remove();
  state.user = user;
  state.page = user && user.role !== 'Admin' ? 'records' : 'reports';
  state.records = [];
  state.filtered = [];
  state.users = [];
  state.movements = [];
  state.movementSupportsRemarks = true;
  state.summary = { departments: user?.role === 'Admin' ? [] : (user?.department ? [user.department] : []), locations: [] };
  state.departmentSummary = null;
  state.pendingUsers = null;
  state.pendingUsersFetched = 0;
  state.pendingFiles = null;
  state.pendingFilesFetched = 0;
  state.pendingFilesFilter = 'all';
  state.pendingFilesSearch = '';
  state.pendingFilesDept = '';
  state.pendingFilesUser = '';
  state.pendingPagesSearch = '';
  state.pendingPagesDept = '';
  state.archiveBreakdown = null;
  state.archiveBreakdownFetched = 0;
  state.archiveTab = 'dept';
  state.archiveSearch = '';
  state.cronStatus = null;
  state.summaryDetailed = false;
  state.summaryFetched = 0;
  state.partsAt = 0;
  state.departmentSummaryFetched = 0;
  state.dataStatus = null;
  state.dataStatusAt = 0;
  state.live = false;
  state.hasMore = false;
  state.filters = {};
  state.currentPage = 1;
  state.recordsSnapshot = false;
  state.recordTotal = 0;
  state.recordsStale = false;
  state.recordsCachedAt = '';
  state.movementEditId = null;
  state.recCache = new Map();
  state.prefetching = null;
  state.paging = false;
}

function login() {
  app.innerHTML = `<section class="login"><div class="login-art"><span class="blob b1"></span><span class="blob b2"></span><div class="art-brand"><span class="logo">${ic('folder', 24)}</span>Manga Archive</div><div class="art-copy"><h2>Every record, <span>archived &amp; traceable.</span></h2><p>Scan, index, approve and archive documents, with live progress reports straight from the company archive.</p><ul class="art-points"><li style="--i:0"><i>${ic('check', 14)}</i>Live archive and materialized view speed</li><li style="--i:1"><i>${ic('check', 14)}</i>Department based secure access</li><li style="--i:2"><i>${ic('check', 14)}</i>Day, week and month progress reports</li></ul></div><div class="art-visual"><div class="fcard"><small>DAY WISE ARCHIVE</small><b>Daily scanning</b><div class="mini-bars"><i style="--h:38;--i:0"></i><i style="--h:62;--i:1"></i><i style="--h:45;--i:2"></i><i style="--h:80;--i:3"></i><i style="--h:58;--i:4"></i><i style="--h:92;--i:5"></i><i style="--h:70;--i:6"></i><i style="--h:100;--i:7"></i></div></div><div class="fcard c2"><small>MONTHLY TREND</small><b>Progress</b><svg class="spark" viewBox="0 0 150 54" aria-hidden="true"><path class="area" d="M2 44 L24 34 L46 38 L68 22 L90 26 L112 10 L148 14 V54 H2Z"/><path d="M2 44 L24 34 L46 38 L68 22 L90 26 L112 10 L148 14"/></svg></div></div><div class="art-foot">© SNGPL IT-MIS · Manga Archive</div></div><div class="login-panel"><div class="login-card" id="login-card"><div class="login-mark">${ic('folder', 28)}</div><h1>Welcome back</h1><p class="lead">Sign in to continue to Manga Archive</p><form id="login-form" class="login-form"><div><label for="username">Username</label><div class="inp-wrap">${ic('user', 18)}<input id="username" name="username" placeholder="Company username" autocomplete="username" required></div></div><div><label for="password">Password</label><div class="inp-wrap">${ic('lock', 18)}<input id="password" name="password" type="password" placeholder="Password" autocomplete="current-password" required><button type="button" class="pw-toggle" id="pw-toggle" aria-label="Show password">${ic('eye', 18)}</button></div><span class="caps" id="caps" hidden>Caps Lock is on</span></div><div class="login-row"><label class="remember"><input type="checkbox" name="remember" id="remember"> Remember username</label></div><div class="login-error" id="login-error" role="alert" hidden></div><button class="login-submit" id="login-submit"><span id="login-submit-label">Sign In</span><span class="login-spinner" id="login-spinner" aria-hidden="true" hidden></span></button><div class="login-progress" id="login-progress" role="status" aria-live="polite" hidden>Checking company login…</div></form><div class="login-help">${state.authMode === 'oracle-ldap' ? 'Use your company username and password. Admin opens Progress Report; standard users open their assigned department records.' : 'Initial local sign-in: <b>admin</b> / <b>Archive@123</b><br>Change this password after sign-in.'}</div></div></div></section>`;
  {
    const u = document.querySelector('#username');
    try {
      const saved = localStorage.getItem('manga-username');
      if (saved) { u.value = saved; document.querySelector('#remember').checked = true; document.querySelector('#password').focus(); }
      else u.focus();
    } catch { u.focus(); }
    const pw = document.querySelector('#password'), tg = document.querySelector('#pw-toggle');
    tg.addEventListener('click', () => {
      const show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      tg.innerHTML = ic(show ? 'eyeoff' : 'eye', 18);
      tg.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      pw.focus();
    });
    const caps = e => { document.querySelector('#caps').hidden = !(e.getModifierState && e.getModifierState('CapsLock')); };
    pw.addEventListener('keydown', caps);
    pw.addEventListener('keyup', caps);
  }
  document.querySelector('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form = new FormData(e.currentTarget), button = document.querySelector('#login-submit');
    button.disabled = true; button.setAttribute('aria-busy', 'true');
    document.querySelector('#login-submit-label').textContent = 'Signing in…';
    document.querySelector('#login-spinner').hidden = false;
    document.querySelector('#login-progress').hidden = false;
    const eb = document.querySelector('#login-error'); if (eb) eb.hidden = true;
    await new Promise(resolve => requestAnimationFrame(resolve));
    try {
      const r = await request('/api/login', { method: 'POST', body: JSON.stringify({ username: form.get('username'), password: form.get('password') }) });
      try {
        if (document.querySelector('#remember')?.checked) localStorage.setItem('manga-username', String(form.get('username') || ''));
        else localStorage.removeItem('manga-username');
      } catch {}
      resetUserView(r.user);
      state.csrf = r.csrf;
      state.page = r.user.role === 'Admin' ? 'reports' : 'records';
      state.authMode = r.authMode || 'local';
      state.live = !!r.oracleEnabled;
      if (state.live) hydrateFromCached(r.cached);
      await render();
    } catch (err) {
      button.disabled = false; button.removeAttribute('aria-busy');
      document.querySelector('#login-submit-label').textContent = 'Sign In';
      document.querySelector('#login-spinner').hidden = true;
      document.querySelector('#login-progress').hidden = true;
      const box = document.querySelector('#login-error');
      if (box) { box.textContent = err.message; box.hidden = false; }
      const card = document.querySelector('#login-card');
      if (card) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
    }
  });
}

function connHtml() {
  const st = state.dataStatus;
  if (!state.live) return '<b class="conn off">Sample mode</b>Oracle live mode is off on this server.';
  if (!st) return '<b class="conn wait">Checking connection…</b>Release 1.2 · Materialized Cache';
  if (st.connected === false) return `<b class="conn bad">Oracle not connected</b>${esc(st.message || 'The database did not answer.')}`;
  return `<b class="conn ok">APEX connected</b>${esc(st.user || 'DATACENT')} · ${esc(st.service || 'APEXDB_PROD')}`;
}
function paintConn() { const el = document.querySelector('#conn'); if (el) el.innerHTML = connHtml(); }

function shell() {
  const u = state.user, initial = esc((u.name || u.username).slice(0, 1).toUpperCase());
  const activeNav = SUB_PAGES[state.page] ? 'reports' : state.page;
  const groups = NAVG.map(([g, keys]) => {
    const items = keys.filter(navAllowed).map(k => nav.find(n => n[0] === k)).filter(Boolean);
    if (!items.length) return '';
    return `<div class="side-group">${g}</div>` + items.map(([k, i, label]) => `<a href="#${k}" class="side-link ${activeNav === k ? 'active' : ''}" data-page="${k}" title="${label}"><span class="side-icon">${ic(i)}</span><span class="tx">${label}</span></a>`).join('');
  }).join('');
  return `<div class="shell${state.collapsed ? ' collapsed' : ''}" id="shell"><header class="topbar"><div class="tb-brand"><span class="logo">${ic('folder', 22)}</span><span class="tx"><b>Manga Archive</b><small>SNGPL Document Vault</small></span></div><button class="icon-button hamburger" id="toggle-nav" aria-label="Open navigation">${ic('menu')}</button><button class="icon-button collapse-btn" id="collapse-nav" aria-label="Collapse sidebar" title="Collapse sidebar">${ic('menu')}</button><form class="tb-search" id="quick-search" role="search">${ic('search', 18)}<input type="search" id="quick-search-input" placeholder="Search records…" aria-label="Quick search records" autocomplete="off"></form><div class="top-actions"><button class="tour-pill-btn" id="start-tour-btn" type="button" title="Start animated interactive app tour">${ic('tour', 16)}<span>App Tour</span></button><button class="icon-button" id="theme-toggle" aria-label="Switch colour theme" title="Switch theme">${ic('palette')}</button><div class="top-user"><span class="avatar">${initial}</span><span class="user-name"><b>${esc(u.username)}</b><small>${esc(u.role)}${u.department ? ' · ' + esc(u.department) : ''}</small></span><button class="icon-button" id="account-menu" aria-label="Account menu">${ic('chev')}</button></div></div></header><div class="shell-body"><aside class="sidebar" id="sidebar"><nav class="side-links" aria-label="Main navigation">${groups}</nav><div class="side-bottom tx" id="conn">${connHtml()}</div></aside><main class="main" id="main"></main></div><footer class="app-foot"><span>© SNGPL IT-MIS · Manga Archive</span><span>${state.live ? 'Live Oracle data · 5m Materialized View Cron' : 'Local sample data'}</span></footer></div><div id="bot-root">${botHtml()}</div>`;
}

function head(title, sub, action = '') {
  const item = nav.find(n => n[0] === state.page);
  const subItem = SUB_PAGES[state.page];
  const grp = NAVG.find(g => g[1].includes(state.page));
  const iconName = item ? item[1] : (subItem ? subItem[0] : 'dash');
  const groupName = grp ? grp[0] : (subItem ? subItem[2] : 'Main');
  const crumbTitle = item ? item[2] : (subItem ? subItem[1] : esc(title));
  return `<div class="page-head"><span class="hero-ico" aria-hidden="true">${ic(iconName, 92)}</span><div><div class="crumb">Manga Archive <i>/</i> ${groupName} <i>/</i> <b>${crumbTitle}</b></div><h1>${title}</h1><p>${sub}</p></div><div class="head-actions">${action}</div></div>`;
}

function stat(label, value, foot, icon, color = '#eaf3ff', opts = {}) {
  const cls = { '#eaf3ff': 'g1', '#fff3df': 'g2', '#fff5e0': 'g2', '#e5f6f0': 'g3', '#f8eafa': 'g4' }[color] || 'g1';
  const k = { '▤': 'doc', '◷': 'clock', '▧': 'folder', '⌛': 'clock', '⌖': 'target' }[icon] || 'doc';
  const pageAttr = opts.page ? ` data-page="${esc(opts.page)}"${opts.scope ? ` data-scope="${esc(opts.scope)}"` : ''} role="button" tabindex="0"` : '';
  const idAttr = opts.id ? ` id="${esc(opts.id)}"` : '';
  const clickCls = opts.page ? ' clickable' : '';
  const hint = opts.page ? '<span class="card-cta">View details →</span>' : '';
  return `<article class="stat-card ${cls}${clickCls}"${pageAttr}${idAttr}><div class="stat-top"><div class="stat-icon">${ic(k, 24)}</div>${hint}</div><div class="stat-label">${label}</div><div class="stat-value">${value}</div><div class="stat-foot">${foot}</div></article>`;
}

function panel(title, body, subtitle = '') {
  return `<section class="panel"><div class="panel-head"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div></div>${body}</section>`;
}

function recordRows(rows, actions = true) {
  if (!rows.length) return `<tr><td colspan="10" class="empty">No records match these filters.</td></tr>`;
  if (state.live) {
    return rows.map(r => `<tr><td><a class="link-button" href="${esc(r.archiveUrl || '#')}" target="_blank" rel="noopener">LINK</a></td><td title="${esc(r.subject)}">${esc(r.subject)}</td><td>${dateFmt(r.date)}</td><td>${esc(r.folder || '—')}</td><td>${esc(r.from || '—')}</td><td>${fmt(r.pageCount)}</td><td>${esc(r.location || '—')}</td><td>${esc(r.subDepartment || '—')}</td><td>${esc(r.username || '—')}</td><td>${esc(r.userLocation || '—')}</td></tr>`).join('');
  }
  return rows.map(r => `<tr><td>${esc(r.reference || '—')}</td><td title="${esc(r.subject)}">${esc(r.subject)}</td><td>${dateFmt(r.date)}</td><td>${esc(r.folder || '—')}</td><td>${esc(r.from || '—')}</td><td>${fmt(r.pageCount)}</td><td>${esc(r.department || '—')}</td><td>${esc(r.location || '—')}</td><td><span class="badge ${r.status === 'pending' ? 'pending' : ''}">${r.status === 'pending' ? 'Pending' : 'Archived'}</span></td>${actions ? `<td><button class="link-button" data-action="edit-record" data-id="${r.id}">Edit</button>${state.user.role === 'Admin' ? ` · <button class="link-button" data-action="delete-record" data-id="${r.id}">Delete</button>` : ''}</td>` : ''}</tr>`).join('');
}

function recordsTable(rows, { actions = true, toolbar = true } = {}) {
  return `<section class="panel">${toolbar ? `<div class="table-tools"><input id="record-search" placeholder="Search all text columns" value="${esc(state.filters.search || '')}"><select id="record-per-page"><option ${state.perPage === 10 ? 'selected' : ''}>10</option><option ${state.perPage === 25 ? 'selected' : ''}>25</option><option ${state.perPage === 50 ? 'selected' : ''}>50</option><option ${state.perPage === 100 ? 'selected' : ''}>100</option></select>${!state.live && state.user.role === 'Admin' ? `<button class="secondary small" data-action="import-csv">Import CSV</button>` : ''}${state.live ? '' : `<button class="secondary small" data-action="export-csv">Export CSV</button><button class="primary small" data-action="new-record">＋ Add record</button>`}</div>` : ''}<div class="table-wrap"><table><thead><tr>${state.live ? '<th>Archive link</th><th>Subject</th><th>Date</th><th>Folder</th><th>From</th><th>Page count</th><th>Location</th><th>Sub department</th><th>Username</th><th>User location</th>' : '<th>Reference</th><th>Subject</th><th>Date</th><th>Folder</th><th>From</th><th>Page count</th><th>Department</th><th>Location</th><th>Status</th>'}${!state.live && actions ? '<th>Actions</th>' : ''}</tr></thead><tbody>${recordRows(rows, actions)}</tbody></table></div><div class="table-foot"><span id="record-total">${state.live ? `Showing ${rows.length} live rows${state.hasMore ? ' · more available' : ''}` : `${fmt(state.recordTotal ?? (state.filtered.length || rows.length))} records`}</span><div class="pager"><button class="secondary small" data-action="page-prev">← Previous</button><button class="secondary small" data-action="page-next">Next →</button></div></div></section>`;
}

function statCount(summary, key, fallback) {
  if (!summary) return '…';
  return summary?.snapshot ? fmt(summary.snapshot[key]) : fmt(fallback);
}

function chartBars(data, o = {}) {
  if (typeof o === 'number') o = {};
  const limit = o.limit || 12;
  let entries = Object.entries(data || {});
  entries = o.sort === 'value'
    ? entries.sort((a, b) => b[1] - a[1]).slice(0, limit)
    : entries.sort((a, b) => String(a[0]).localeCompare(String(b[0]))).slice(-limit);
  if (!entries.length) return '<div class="empty">No archive activity is available for this period.</div>';
  const lab = k => {
    k = String(k);
    if (k.includes('|')) return k.split('|')[1];
    return /^\d{4}-\d{2}-\d{2}$/.test(k) ? new Date(k + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase() : k;
  };
  const labels = entries.map(e => lab(e[0]));
  const max = Math.max(...entries.map(x => Number(x[1]) || 0), 1);
  const longest = Math.max(...labels.map(l => l.length));
  const vert = o.vert || longest > 9;
  const lh = Math.min(240, Math.round(longest * 6.4 + 14));
  return `<div class="vscroll"><div class="vbars" style="min-width:${Math.max(entries.length * (vert ? 40 : 90), 280)}px">${entries.map(([k, v], i) => `<div class="vb"><div class="vb-area"><span class="vb-val">${fmt(v)}</span><i class="vb-bar ${o.cls || 'c1'}" style="height:${Math.max(1.5, (Number(v) / max) * 86)}%"></i></div><span class="vb-lab${vert ? ' v' : ''}" ${vert ? `style="height:${lh}px"` : ''} title="${esc(labels[i])}">${esc(labels[i])}</span></div>`).join('')}</div></div>`;
}

function donut(data, total) {
  const entries = Object.entries(data || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const colors = ['#2563eb', '#059669', '#f59e0b', '#dc2626', '#7c3aed', '#0891b2', '#ea580c', '#db2777'];
  let deg = 0;
  const segs = [];
  const stops = entries.map(([name, v], i) => {
    const start = deg;
    deg += total ? Math.max(1, (v / total) * 360) : 45;
    segs.push([name, start, deg, v]);
    return `${colors[i % colors.length]} ${start}deg ${deg}deg`;
  });
  const gradient = stops.length ? `conic-gradient(${stops.join(',')})` : '#e5edf2';
  return `<div class="donut-wrap"><div class="donut-box" style="position:relative" data-segments="${esc(JSON.stringify(segs))}"><div class="donut" style="background:${gradient}"></div><div class="donut-center"><strong>${fmt(total)}</strong><span>ARCHIVED PAGES</span></div></div><div class="legend">${entries.map(([name, v], i) => `<div class="legend-item legend-link" data-dept="${esc(name)}" role="button" tabindex="0" title="Open records of ${esc(name)}"><i class="legend-dot" style="background:${colors[i % colors.length]}"></i>${esc(name)} <b>${fmt(v)}</b></div>`).join('')}</div></div>`;
}

async function loadDimensions() {
  const epoch = state.sessionEpoch;
  if (state.user?.role !== 'Admin') {
    state.summary = { ...(state.summary || {}), departments: state.user?.department ? [state.user.department] : [], locations: [] };
    return;
  }
  const data = await request('/api/dimensions');
  if (epoch === state.sessionEpoch) state.summary = { ...(state.summary || {}), ...data };
}

async function loadDepartmentSummary() {
  const epoch = state.sessionEpoch;
  if (state.departmentSummary && Date.now() - state.departmentSummaryFetched < 60000) return;
  const data = await request('/api/department-summary');
  if (epoch === state.sessionEpoch) {
    state.departmentSummary = data;
    state.departmentSummaryFetched = Date.now();
    if (data.refreshing) refreshSoon('dept', ['department'], () => { state.departmentSummaryFetched = 0; return loadDepartmentSummary(); });
    else clearRefresh('dept');
  }
}

async function loadSummary(dashboardOnly = false) {
  const epoch = state.sessionEpoch;
  if (state.summary && Date.now() - state.summaryFetched < 60000 && (dashboardOnly || state.summaryDetailed)) return;
  const data = await request('/api/summary' + (dashboardOnly ? '?view=dashboard' : ''));
  if (epoch !== state.sessionEpoch) return;
  state.summary = data;
  state.summaryDetailed = !dashboardOnly;
  state.summaryFetched = Date.now();
  if (state.summary.source === 'Oracle live data') {
    state.live = true;
    if (state.summary.accessRole) {
      state.user.role = state.summary.accessRole;
      state.user.department = state.summary.userDepartment || state.user.department;
      state.user.subDepartment = state.summary.userSubDepartment || state.user.subDepartment;
    }
  }
  if (!state.live || Array.isArray(state.summary.byScanUserDate)) Object.assign(state.summary, { _archive: true, _scan: true, _pending: true });
  if (data.refreshing) refreshSoon('summary', ['home', 'search', 'reports'], () => { state.summaryFetched = 0; return loadSummary(dashboardOnly); });
  else clearRefresh('summary');
}

const detailScope = () => state.detailScope === 'mine' ? 'mine' : 'all';
const scopeQs = () => detailScope() === 'mine' ? '?scope=mine' : '';

async function loadPendingUsers(force = false) {
  const epoch = state.sessionEpoch;
  const sc = detailScope();
  if (!force && state.pendingUsers && (state.pendingUsers.scope || 'all') === sc && Date.now() - state.pendingUsersFetched < 60000) return state.pendingUsers;
  const data = await request('/api/pending-pages' + scopeQs());
  if (epoch === state.sessionEpoch) {
    state.pendingUsers = { ...data, scope: data.scope || sc };
    state.pendingUsersFetched = Date.now();
    if (data.refreshing) refreshSoon('pending-pages', ['pending-pages'], () => loadPendingUsers(true));
    else clearRefresh('pending-pages');
  }
  return data;
}

async function loadPendingFiles(force = false) {
  const epoch = state.sessionEpoch;
  const sc = detailScope();
  if (!force && state.pendingFiles && (state.pendingFiles.scope || 'all') === sc && Date.now() - state.pendingFilesFetched < 60000) return state.pendingFiles;
  const data = await request('/api/pending-files' + scopeQs());
  if (epoch === state.sessionEpoch) {
    state.pendingFiles = { ...data, scope: data.scope || sc };
    state.pendingFilesFetched = Date.now();
    if (data.refreshing) refreshSoon('pending-files', ['pending-files'], () => loadPendingFiles(true));
    else clearRefresh('pending-files');
  }
  return data;
}

async function loadArchiveBreakdown(force = false) {
  const epoch = state.sessionEpoch;
  const sc = detailScope();
  if (!force && state.archiveBreakdown && (state.archiveBreakdown.scope || 'all') === sc && Date.now() - state.archiveBreakdownFetched < 60000) return state.archiveBreakdown;
  const data = await request('/api/archive-breakdown' + scopeQs());
  if (epoch === state.sessionEpoch) {
    state.archiveBreakdown = { ...data, scope: data.scope || sc };
    state.archiveBreakdownFetched = Date.now();
    if (data.refreshing) refreshSoon('archived-pages', ['archived-pages'], () => loadArchiveBreakdown(true));
    else clearRefresh('archived-pages');
  }
  return data;
}

async function loadCronStatus(force = false) {
  if (!force && state.cronStatus && Date.now() - (state.cronStatusAt || 0) < 30000) return;
  try {
    state.cronStatus = await request('/api/cron-status');
    state.cronStatusAt = Date.now();
  } catch {}
}

async function fetchRecordsCached(params) {
  const key = params.toString();
  if (state.live && state.recCache) {
    const hit = state.recCache.get(key);
    if (hit && Date.now() - hit.at < 120000) return hit.result;
  }
  const result = await request('/api/records?' + params);
  if (state.live && !result.stale && !result.refreshing) {
    const m = state.recCache || (state.recCache = new Map());
    m.set(key, { at: Date.now(), result });
    if (m.size > 40) m.delete(m.keys().next().value);
  }
  return result;
}

function prefetchNextRecords() {
  if (!state.live || !state.hasMore || !['records', 'search'].includes(state.page)) return;
  const params = new URLSearchParams({ ...state.filters, page: state.currentPage + 1, perPage: state.perPage });
  const key = params.toString();
  if (state.recCache?.has(key) || state.prefetching === key) return;
  state.prefetching = key;
  const epoch = state.sessionEpoch;
  fetchRecordsCached(params).catch(() => {}).finally(() => { if (epoch === state.sessionEpoch && state.prefetching === key) state.prefetching = null; });
}

async function changePage(delta) {
  const target = state.currentPage + delta;
  if (target < 1 || state.paging) return;
  const main = document.querySelector('#main'), sh = document.querySelector('#shell');
  state.paging = true; state.currentPage = target;
  main?.classList.add('busy'); sh?.classList.add('loading');
  try {
    await loadRecords();
    if (main) await paintPage(main);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) {
    state.currentPage -= delta;
    toast(e.message || 'Could not load this page.', true);
  } finally {
    state.paging = false;
    main?.classList.remove('busy'); sh?.classList.remove('loading');
  }
}

async function loadRecords(query = {}) {
  const epoch = state.sessionEpoch, username = state.user?.username;
  const params = new URLSearchParams({ ...state.filters, page: state.currentPage, perPage: state.perPage, ...query });
  const result = await fetchRecordsCached(params);
  if (epoch !== state.sessionEpoch || username !== state.user?.username) return result;
  state.records = result.records;
  state.filtered = state.records;
  state.recordsStale = !!result.stale;
  state.recordsCachedAt = result.cachedAt || '';
  state.recordTotal = result.total;
  state.hasMore = !!result.hasMore;
  state.recordsSnapshot = false;
  if (state.live && state.user && Object.keys(state.filters).length === 0 && Number(params.get('page')) === 1) {
    try {
      sessionStorage.setItem(`manga-live-v3:${state.user.role}:${state.user.username}:${encodeURIComponent(state.user.department || '')}:${params.get('perPage')}`, JSON.stringify({ savedAt: Date.now(), result }));
    } catch {}
  }
  if (result.refreshing) refreshSoon('records', ['records', 'home', 'search'], () => loadRecords(query));
  else clearRefresh('records');
  return result;
}

async function loadDataStatus(force = false) {
  if (!state.live) return;
  if (!force && state.dataStatus && Date.now() - (state.dataStatusAt || 0) < 60000) return;
  try { state.dataStatus = await request('/api/data-status'); }
  catch (e) { state.dataStatus = { configured: true, connected: false, message: e.message }; }
  state.dataStatusAt = Date.now();
  paintConn();
}

async function paintPage(main) {
  main.innerHTML = await pageContent();
  if (state.recordsStale && ['records', 'search', 'home'].includes(state.page)) {
    const note = document.createElement('div');
    note.className = 'banner-note';
    note.textContent = 'Showing your last saved records while the latest data refreshes.' + (state.recordsCachedAt ? ' Cached ' + String(state.recordsCachedAt).replace('T', ' ').slice(0, 16) : '');
    main.prepend(note);
  }
  if (state.live) {
    document.querySelectorAll('button[data-action="new-record"],button[data-action="import-csv"],button[data-action="export-csv"]').forEach(el => el.remove());
  }
  decorateButtons(main);
  prefetchNextRecords();
  wirePage();
}

function skeletonPage() {
  return '<div role="status" aria-label="Loading"><div class="skeleton sk-head"></div><div class="sk-cards"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div><div class="skeleton sk-panel"></div><div class="sk-note">Loading data from the archive…</div></div>';
}
function clearRefresh(kind) { state['rc_' + kind] = 0; }
function refreshSoon(kind, pages, fn) {
  if (state['rs_' + kind] || (state['rc_' + kind] || 0) >= 3) return;
  state['rs_' + kind] = true;
  state['rc_' + kind] = (state['rc_' + kind] || 0) + 1;
  const epoch = state.sessionEpoch;
  setTimeout(async () => {
    state['rs_' + kind] = false;
    if (!state.user || epoch !== state.sessionEpoch) return;
    try { await fn(); } catch {}
    if (epoch !== state.sessionEpoch || !pages.includes(state.page)) return;
    const a = document.activeElement;
    if (a && ['INPUT', 'SELECT', 'TEXTAREA'].includes(a.tagName)) return;
    const m = document.querySelector('#main');
    if (m) await paintPage(m);
  }, 4000);
}

async function loadSummaryParts(onUpdate, tries = 0) {
  const epoch = state.sessionEpoch;
  if (!state.live) {
    try { await loadSummary(); }
    catch (e) { state.partErr = { archive: e.message, scan: e.message, pending: e.message }; }
    if (epoch === state.sessionEpoch) onUpdate();
    return;
  }
  const sm = state.summary || {};
  if (state.partsAt && Date.now() - state.partsAt < 45000 && sm._archive && sm._scan && sm._pending) {
    onUpdate();
    return;
  }
  state.partErr = {};
  let again = false;
  await Promise.all(['archive', 'scan', 'pending'].map(async name => {
    try {
      const { part, refreshing, ...data } = await request('/api/summary?part=' + name);
      if (epoch !== state.sessionEpoch) return;
      state.summary = { ...(state.summary || {}), ...data, ['_' + name]: true };
      if (refreshing) again = true;
    } catch (e) {
      if (epoch === state.sessionEpoch) state.partErr[name] = e.message;
    }
    if (epoch === state.sessionEpoch) onUpdate();
  }));
  if (epoch !== state.sessionEpoch) return;
  state.partsAt = Date.now();
  if (again && tries < 3) {
    setTimeout(() => {
      if (state.user && state.page === 'reports' && epoch === state.sessionEpoch) {
        state.partsAt = 0;
        loadSummaryParts(onUpdate, tries + 1);
      }
    }, 3500);
  }
}

async function render() {
  if (!state.user) { login(); return; }
  if (!navAllowed(state.page)) state.page = 'records';
  const existingShell = document.querySelector('#shell');
  if (!existingShell) {
    app.innerHTML = shell();
  } else {
    // Update active sidebar link cleanly without destroying bot state
    const activeNav = SUB_PAGES[state.page] ? 'reports' : state.page;
    document.querySelectorAll('.side-link').forEach(a => a.classList.toggle('active', a.dataset.page === activeNav));
  }
  if (state.live) loadDataStatus().catch(() => {});
  const main = document.querySelector('#main');
  const pageAtStart = state.page, renderEpoch = state.sessionEpoch;
  if (pageAtStart !== 'reports' || !(state.summary?._archive && state.summary?._scan && state.summary?._pending)) {
    main.innerHTML = skeletonPage();
  }

  try {
    if (renderEpoch !== state.sessionEpoch) return;
    if (pageAtStart === 'reports') {
      loadCronStatus().then(() => {
        if (state.user && state.page === 'reports') {
          const pill = document.querySelector('#cron-pill');
          if (pill) pill.outerHTML = cronPillHtml();
        }
      }).catch(() => {});
      await paintPage(main);
      loadSummaryParts(() => {
        if (!state.user || state.page !== 'reports') return;
        const a = document.activeElement;
        if (a && a.hasAttribute && a.hasAttribute('data-table-filter')) return;
        const m = document.querySelector('#main');
        if (m) paintPage(m);
      });
      return;
    }
    if (pageAtStart === 'pending-pages') {
      if (state.pendingUsers && (state.pendingUsers.scope || 'all') === detailScope()) {
        await paintPage(main);
        loadPendingUsers(true).then(async () => { if (state.user && state.page === 'pending-pages') await paintPage(document.querySelector('#main')); }).catch(() => {});
        return;
      }
      await Promise.all([loadPendingUsers(true), loadPendingFiles(true).catch(() => null)]);
      if (renderEpoch === state.sessionEpoch) await paintPage(main);
      return;
    }
    if (pageAtStart === 'pending-files') {
      if (state.pendingFiles && (state.pendingFiles.scope || 'all') === detailScope()) {
        await paintPage(main);
        loadPendingFiles(true).then(async () => { if (state.user && state.page === 'pending-files') await paintPage(document.querySelector('#main')); }).catch(() => {});
        return;
      }
      await loadPendingFiles(true);
      if (renderEpoch === state.sessionEpoch) await paintPage(main);
      return;
    }
    if (pageAtStart === 'archived-pages') {
      if (state.archiveBreakdown && (state.archiveBreakdown.scope || 'all') === detailScope()) {
        await paintPage(main);
        loadArchiveBreakdown(true).then(async () => { if (state.user && state.page === 'archived-pages') await paintPage(document.querySelector('#main')); }).catch(() => {});
        return;
      }
      await loadArchiveBreakdown(true);
      if (renderEpoch === state.sessionEpoch) await paintPage(main);
      return;
    }
    if (pageAtStart === 'home') {
      if (state.recordsSnapshot) {
        await paintPage(main);
        loadRecords({ perPage: 10 }).then(async () => {
          if (state.user && state.page === 'home') {
            const currentMain = document.querySelector('#main');
            if (currentMain) await paintPage(currentMain);
          }
        }).catch(error => console.warn('Live archive refresh failed; showing the saved Oracle rows:', error));
      } else {
        await loadRecords({ perPage: 10 });
        await paintPage(main);
      }
      loadSummary(true).then(async () => {
        if (state.user && state.page === 'home') {
          const currentMain = document.querySelector('#main');
          if (currentMain) await paintPage(currentMain);
        }
      }).catch(error => console.warn('Dashboard report totals could not be refreshed:', error));
      return;
    }
    const jobs = [];
    if (pageAtStart === 'search' && !state.live) jobs.push(loadSummary(true));
    if (pageAtStart === 'records' && state.live && state.recordsSnapshot) {
      if (state.user.role !== 'Admin') state.summary = { ...(state.summary || {}), departments: state.user.department ? [state.user.department] : [], locations: [] };
      await paintPage(main);
      loadRecords().then(async () => { if (state.user && state.page === 'records') { const currentMain = document.querySelector('#main'); if (currentMain) await paintPage(currentMain); } }).catch(error => console.warn('Archive refresh failed; keeping the saved rows:', error));
      if (state.user.role === 'Admin') loadDimensions().then(async () => { if (state.page === 'records') { const currentMain = document.querySelector('#main'); if (currentMain) await paintPage(currentMain); } }).catch(error => console.warn('Department filter options could not be refreshed:', error));
      return;
    }
    if (['records', 'search'].includes(pageAtStart)) jobs.push(loadRecords());
    if (pageAtStart === 'department') jobs.push(state.live ? loadDepartmentSummary() : loadSummary());
    if (pageAtStart === 'users' && state.user.role === 'Admin') jobs.push(request('/api/users').then(result => { state.users = result.users; }));
    if (pageAtStart === 'login-logs' && state.user.role === 'Admin') jobs.push(request('/api/login-logs').then(result => { state.loginLogs = result; }));
    if (pageAtStart === 'movements') jobs.push(request('/api/movements').then(result => { state.movements = result.movements; state.movementSupportsRemarks = result.supportsRemarks !== false; }));
    await Promise.all(jobs);
    if (renderEpoch !== state.sessionEpoch) return;
    if (pageAtStart === 'records' || pageAtStart === 'search') {
      if (!state.live) await loadSummary(true);
      else if (state.user.role !== 'Admin') await loadDimensions();
      await paintPage(main);
      if (state.live && state.user.role === 'Admin') loadDimensions().then(async () => { if (state.page === pageAtStart) { const currentMain = document.querySelector('#main'); if (currentMain) await paintPage(currentMain); } }).catch(error => console.warn('Department filter options could not be refreshed:', error));
      return;
    }
    await paintPage(main);
  } catch (err) {
    main.innerHTML = `<section class="panel"><div class="empty">${esc(err.message)}</div></section>`;
  }
}

async function pageContent() {
  switch (state.page) {
    case 'home': return homePage();
    case 'records': return recordsPage();
    case 'reports': return reportsPage();
    case 'pending-pages': return pendingPagesPage();
    case 'pending-files': return pendingFilesPage();
    case 'archived-pages': return archivedPagesPage();
    case 'movements': return movementsPage();
    case 'users': return usersPage();
    case 'login-logs': return loginLogsPage();
    case 'department': return departmentPage();
    case 'search': return searchPage();
    case 'workflow': return workflowPage();
    default: return reportsPage();
  }
}

function cronPillHtml() {
  const c = state.cronStatus;
  if (!state.live) return '';
  if (!c) return `<div class="cron-bar" id="cron-pill"><span><b>Materialized View Cache</b> · 5-min Cron Active</span>${state.user?.role === 'Admin' ? `<button class="secondary small" data-action="cron-refresh">Refresh Now</button>` : ''}</div>`;
  const mvLabel = c.mviewsActive ? 'Oracle Materialized Views Active' : 'App Materialized Cache';
  const lastStr = c.lastRunAt ? timeAgo(c.lastRunAt) : 'warming…';
  const durStr = c.lastDurationMs != null ? ` (${c.lastDurationMs}ms)` : '';
  return `<div class="cron-bar" id="cron-pill"><div class="cron-info"><span class="cron-dot ${c.running ? 'busy' : 'ok'}"></span><b>${mvLabel}</b> · Cron every ${c.intervalMinutes || 5} min · Last refresh: ${esc(lastStr)}${esc(durStr)}</div>${state.user?.role === 'Admin' ? `<button class="secondary small" data-action="cron-refresh" ${c.running ? 'disabled' : ''}>${c.running ? 'Refreshing…' : 'Refresh Now'}</button>` : ''}</div>`;
}

function lineChart(data, limit = 14) {
  const entries = Object.entries(data || {}).sort((a, b) => String(a[0]).localeCompare(String(b[0]))).slice(-limit);
  if (!entries.length) return '<div class="empty">No daily trend data available yet.</div>';
  const W = 640, H = 240, padL = 48, padR = 20, padT = 24, padB = 42;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const vals = entries.map(e => Number(e[1]) || 0);
  const max = Math.max(...vals, 1);
  const stepX = entries.length > 1 ? plotW / (entries.length - 1) : 0;
  const pts = entries.map(([k, v], i) => {
    const x = entries.length > 1 ? padL + i * stepX : padL + plotW / 2;
    const y = padT + plotH - ((Number(v) || 0) / max) * plotH;
    const d = new Date(k + 'T00:00:00');
    const lab = isNaN(d) ? k : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    return { x, y, v: Number(v) || 0, lab, raw: k };
  });
  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;
  const gridTicks = [0, 0.25, 0.5, 0.75, 1].map(t => {
    const y = padT + plotH - t * plotH;
    const val = Math.round(max * t);
    return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="4 4"/><text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#64748b">${fmt(val)}</text>`;
  }).join('');
  const labelEvery = entries.length > 9 ? 2 : 1;
  const dots = pts.map((p, i) => `<g class="lc-pt"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#fff" stroke="var(--p2)" stroke-width="2.5"><title>${esc(p.lab)}: ${fmt(p.v)} pages</title></circle><text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--ink)">${fmt(p.v)}</text>${i % labelEvery === 0 || i === pts.length - 1 ? `<text x="${p.x.toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="10" fill="#475569">${esc(p.lab)}</text>` : ''}</g>`).join('');
  return `<div class="lc-wrap"><svg viewBox="0 0 ${W} ${H}" class="lc-svg" role="img" aria-label="Daily archive pages line chart"><defs><linearGradient id="lcGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2563eb" stop-opacity="0.32"/><stop offset="100%" stop-color="#2563eb" stop-opacity="0.02"/></linearGradient></defs>${gridTicks}<path d="${areaD}" fill="url(#lcGrad)"/><path d="${lineD}" fill="none" stroke="var(--p2)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${dots}</svg></div>`;
}

function homePage() {
  const s = state.summary || { byDept: {}, byDate: {} }, dept = s.byDept || {};
  const recent = (state.records || []).slice(0, 10);
  const source = state.live ? 'Live Oracle data' : 'Local sample data';
  return `${head('Archive Dashboard', 'Executive overview with live KPI cards, daily trend line chart, department bar chart and latest archived files.', `<button class="secondary" data-action="import-csv">Import CSV</button><button class="primary" data-action="new-record">＋ Add record</button>`)}
  <div class="stat-grid">
    ${stat('Total Archived Pages', statCount(state.summary, 'archivedPages', s.archivedPages), 'Click for dept & folder breakdown', '▤', '#eaf3ff', { page: 'archived-pages', id: 'card-dash-archived' })}
    ${stat('Pending Pages', statCount(state.summary, 'pendingPages', s.pendingPages), 'Click for user-wise pending report', '◷', '#fff3df', { page: 'pending-pages', id: 'card-dash-pending' })}
    ${stat('Archived Files', statCount(state.summary, 'scannedDocuments', s.archivedFiles), 'Click to browse all records', '▧', '#e5f6f0', { page: 'records', id: 'card-dash-files' })}
    ${stat('Departments', state.summary ? Object.keys(dept).length : '…', 'Click for department breakdown', '⌖', '#f8eafa', { page: 'archived-pages', id: 'card-dash-depts' })}
  </div>
  <div class="grid-eq">
    ${panel('Daily Archive Trend (Line Chart)', `<div class="panel-body">${lineChart(s.byDate, 14)}</div>`, 'Pages archived over the last 14 active days')}
    ${panel('Top Departments (Bar Chart)', `<div class="panel-body">${chartBars(dept, { limit: 10, sort: 'value', vert: true, cls: 'c2' })}</div>`, 'Archived pages by department')}
  </div>
  ${panel('Latest Archived Records', `<div class="table-wrap"><table><thead><tr>${state.live ? '<th>Link</th>' : ''}<th>File / Subject</th><th>Folder</th><th>Username</th><th>Department</th><th class="num">Page Count</th><th>Date</th></tr></thead><tbody>${recent.length ? recent.map(r => `<tr>${state.live ? `<td><a class="link-button" href="${esc(r.archiveUrl || '#')}" target="_blank" rel="noopener">LINK</a></td>` : ''}<td title="${esc(r.subject)}"><b>${esc(r.subject || '—')}</b></td><td><span class="folder-pill">${ic('folder', 13)} ${esc(r.folder || '—')}</span></td><td>${esc(r.username || '—')}</td><td>${esc(r.department || '—')}</td><td class="num"><b>${fmt(r.pageCount)}</b></td><td>${dateFmt(r.date)}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">No archived records loaded yet.</td></tr>'}</tbody></table></div><div class="table-foot"><span>Showing latest ${recent.length} archived files</span><button class="link-button" data-page="records">Open full archive →</button></div>`, 'Most recently archived files with username, department & page count')}
  <div class="footer">Manga Archive · ${source}</div>`;
}

function recordsPage() {
  const rows = state.records;
  const userFilter = state.filters.username;
  const userBanner = userFilter ? `<div class="banner-note" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><span>Showing archived records for user <b>${esc(userFilter)}</b>${state.filters.department ? ` · Department: <b>${esc(state.filters.department)}</b>` : ''}${state.filters.folder ? ` · Folder: <b>${esc(state.filters.folder)}</b>` : ''}</span><span><button class="secondary small" data-page="department">${ic('arrowL', 14)} Back to Department Wise Record</button> <button class="secondary small" data-action="clear-filters">Show All Records</button></span></div>` : '';
  return `${head('Manga_All_Record', userFilter ? `Showing archived documents for ${esc(userFilter)}.` : (state.user.role === 'Admin' ? 'Browse records across all departments.' : 'Browse all records in your assigned department.'), `<button class="secondary" data-action="import-csv">Import CSV</button><button class="primary" data-action="new-record">＋ Add record</button>`)}${userBanner}<div class="filter-card"><div class="filter-grid"><div class="field"><label>Department</label><select id="filter-department"><option value="">All departments</option>${deptOptions()}</select></div><div class="field"><label>Location</label><select id="filter-location"><option value="">All locations</option>${(state.summary?.locations || []).map(d => `<option ${state.filters.location === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></div><div class="field"><label>Folder</label><input id="filter-folder" value="${esc(state.filters.folder || '')}" placeholder="Folder name"></div><div class="field"><label>From</label><input id="filter-from" value="${esc(state.filters.from || '')}" placeholder="Sender / origin"></div><div class="field"><label>Total pages</label><select id="filter-status"><option value="">All statuses</option><option value="archived" ${state.filters.status === 'archived' ? 'selected' : ''}>Archived</option><option value="pending" ${state.filters.status === 'pending' ? 'selected' : ''}>Pending</option></select></div><div class="filter-actions"><button class="primary small" data-action="apply-filters">Apply filters</button><button class="secondary small" data-action="clear-filters">Reset</button></div></div></div>${recordsTable(rows)}<div class="footer">Archive list · ${fmt(state.recordTotal)} records match</div>`;
}

function groupByWeek(dates) {
  const out = {};
  for (const [date, n] of Object.entries(dates)) {
    const d = new Date(`${date}T00:00:00`);
    if (isNaN(d)) { out[date] = (out[date] || 0) + n; continue; }
    const a = new Date(d); a.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const b = new Date(a); b.setDate(a.getDate() + 6);
    const f = x => x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase();
    const key = `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, '0')}-${String(a.getDate()).padStart(2, '0')}|${f(a)} – ${f(b)}`;
    out[key] = (out[key] || 0) + n;
  }
  return out;
}
function groupByMonthSorted(dates) {
  const out = {};
  for (const [date, n] of Object.entries(dates)) {
    const d = new Date(`${date}T00:00:00`);
    const key = isNaN(d) ? date : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}|${d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`;
    out[key] = (out[key] || 0) + n;
  }
  return out;
}

function reportsPage() {
  const s = state.summary || {};
  const A = !!s._archive, S = !!s._scan, P = !!s._pending, err = state.partErr || {};
  const dept = s.byDept || {}, users = s.byUser || {}, dates = s.byDate || {};
  const total = Object.values(dept).reduce((a, b) => a + b, 0);
  const hold = (ok, key, html, h = 260) => ok ? html : (err[key] ? `<div class="empty">This section could not be loaded: ${esc(err[key])}</div>` : `<div class="panel-body"><div class="skeleton" style="height:${h}px"></div></div>`);
  const scanData = {};
  (s.byScanUserDate || []).forEach(r => {
    const d = new Date(r.date + 'T00:00:00');
    const lab = isNaN(d) ? r.date : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-').toUpperCase();
    scanData[`${r.date}~${String(r.user).toLowerCase()}|${lab} - ${r.user}`] = r.pages;
  });
  const userRows = Object.entries(users).sort((a, b) => b[1] - a[1]).map(([username, pages]) => `<tr><td>${esc(username)}</td><td>${esc((s.userDepartments?.[username] || []).join(', ') || state.users.find(u => u.username === username)?.department || '—')}</td><td class="num">${fmt(pages)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">No user activity in local records.</td></tr>';
  const deptRows = Object.entries(dept).sort((a, b) => b[1] - a[1]).map(([name, pages]) => `<tr><td>${esc(name)}</td><td class="num">${fmt(pages)}</td></tr>`).join('') || '<tr><td colspan="2" class="empty">No department totals available.</td></tr>';
  const tools = `<div class="table-tools"><input type="search" data-table-filter placeholder="Search: all text columns" aria-label="Filter table rows"></div>`;
  const chart = (ok, key, data, opts) => hold(ok, key, `<div class="panel-body">${chartBars(data, opts)}</div>`);
  const pendingFilesFoot = P ? 'Click for pending files & folders' : 'Loading…';

  return `${head('Progress Report', 'Archive volumes by date, department and scanning user. Click any KPI card to drill down into details.', `<button class="secondary" data-action="export-csv">Export current data</button>`)}
  ${cronPillHtml()}
  ${state.user.role === 'Admin' && s.snapshot ? `<div class="banner-note">Displayed APEX totals are the reference snapshot. Charts below summarize the available local records.</div>` : ''}
  ${s.stale || s.partial ? `<div class="banner-note error">${esc(s.note || 'Some data could not be refreshed. Showing the last saved copy.')}</div>` : ''}
  <div class="stat-grid" id="reports-stat-grid">
    ${stat('Scanned pages / archived', A ? statCount(s, 'archivedPages', s.archivedPages) : '…', A ? 'Click for dept & folder breakdown' : 'Loading…', '▤', '#eaf3ff', { page: 'archived-pages', id: 'card-archived-pages' })}
    ${stat('Pending pages', P ? statCount(s, 'pendingPages', s.pendingPages) : '…', P ? 'Click for user & dept pending report' : 'Loading…', '◷', '#fff3df', { page: 'pending-pages', id: 'card-pending-pages' })}
    ${stat('Archived files', A ? fmt(s.archivedFiles) : '…', A ? 'Click to open Manga_All_Record' : 'Loading…', '▧', '#e5f6f0', { page: 'records', id: 'card-archived-files' })}
    ${stat('Pending files', P ? fmt(s.pendingFiles) : '…', pendingFilesFoot, '⌛', '#f8eafa', { page: 'pending-files', id: 'card-pending-files' })}
  </div>
  ${panel('Manga scan username', chart(S, 'scan', scanData, { limit: 40, vert: true, cls: 'c3' }), 'Pages scanned per scan user per day')}
  <div class="grid-eq">
    ${panel('Day wise record archived', chart(S, 'scan', dates, { vert: true, cls: 'c1' }), 'Pages scanned by archive date')}
    ${panel('Week wise record archived', chart(S, 'scan', groupByWeek(dates), { cls: 'c2' }), 'Pages scanned per week (Monday to Sunday)')}
  </div>
  ${panel('Month wise record archived', chart(S, 'scan', groupByMonthSorted(dates), { cls: 'c4' }), 'Pages scanned per month')}
  ${panel('User wise record', A ? `${tools}<div class="table-wrap"><table><thead><tr><th>Username</th><th>Department</th><th class="num">Total archived pages</th></tr></thead><tbody>${userRows}</tbody></table></div><div class="table-foot"><span>${Object.keys(users).length} users</span></div>` : hold(A, 'archive', '', 200), 'Archive pages by archiving user')}
  <div class="grid-eq">
    ${panel('Department wise pages', A ? `${tools}<div class="table-wrap"><table><thead><tr><th>Department</th><th class="num">Page count</th></tr></thead><tbody>${deptRows}</tbody></table></div><div class="table-foot"><span>${Object.keys(dept).length} departments</span></div>` : hold(A, 'archive', '', 260), 'Archived pages per department')}
    ${panel('Department wise total no. of pages', A ? donut(dept, total) : hold(A, 'archive', '', 260), state.live ? 'Pages in linked Oracle archive' : 'Pages represented in local archive rows')}
  </div>`;
}

function ageBadge(days) {
  const d = Number(days) || 0;
  const cls = d >= 30 ? 'age-high' : d >= 7 ? 'age-mid' : 'age-low';
  return `<span class="badge ${cls}">${fmt(d)} ${d === 1 ? 'day' : 'days'}</span>`;
}

function pendingPagesPage() {
  const data = state.pendingUsers || { rows: [], totalUsers: 0, totalFiles: 0, totalPages: 0 };
  const allRows = data.rows || [];
  const depts = [...new Set(allRows.map(r => r.departmentName).filter(Boolean))].sort();
  const q = (state.pendingPagesSearch || '').trim().toLowerCase();
  const deptSel = state.pendingPagesDept || '';
  const rows = allRows.filter(r =>
    (!deptSel || r.departmentName === deptSel) &&
    (!q || [r.pendingUserId, r.pendingWithUser, r.departmentName, r.location, r.assignedDate, r.lastChangeDate].some(v => String(v || '').toLowerCase().includes(q)))
  );
  const maxDays = allRows.reduce((m, r) => Math.max(m, Number(r.daysPending) || 0), 0);
  const inCirc = state.pendingFiles?.inCirculationTotal ?? state.summary?.inCirculationFiles ?? 0;
  const mineScope = detailScope() === 'mine';
  const scopeAttr = mineScope ? ' data-scope="mine"' : '';

  return `${head(mineScope ? `My Pending Pages — ${esc(state.user.username)}` : 'Pending Pages — User & Department Report', mineScope ? `Only your own pending pages (${esc(state.user.department || '')}).` : 'Shows which user and department have pending pages, when they were assigned, and how long they have been pending.', `<button class="secondary" data-page="${mineScope ? 'department' : 'reports'}">${ic('arrowL', 16)} Back to ${mineScope ? 'Department Wise Record' : 'Progress Report'}</button><button class="primary" data-page="pending-files"${scopeAttr}>View Pending Files →</button>`)}
  <div class="stat-grid">
    ${stat('Total Pending Pages', fmt(data.totalPages), data.mvBacked ? 'From Oracle Materialized View' : 'Live pending query', '◷', '#fff3df')}
    ${stat('Pending Files (with pages)', fmt(data.totalFiles), 'Files having PAGE_COUNT > 0', '▧', '#f8eafa', { page: 'pending-files', scope: mineScope ? 'mine' : '' })}
    ${stat('Users With Pending Pages', fmt(data.totalUsers), 'Grouped by user & department', '▤', '#eaf3ff')}
    ${stat('Longest Pending', fmt(maxDays) + ' days', 'Since earliest assigned date', '⌖', '#e5f6f0')}
  </div>
  ${allRows.length === 0 && inCirc > 0 ? `<div class="banner-note"><b>0 pending pages with PAGE_COUNT &gt; 0 right now.</b> ${fmt(inCirc)} workflow files are in circulation but none has a page count yet, so they are not counted as pending.</div>` : ''}
  <section class="panel">
    <div class="panel-head">
      <div><h2>Pending Pages by User &amp; Department</h2><p>Click any user row to inspect their individual pending files and folder names</p></div>
      <div class="head-actions"><button class="secondary small" id="refresh-pending-pages">${ic('refresh', 15)} Refresh</button></div>
    </div>
    <div class="table-tools">
      <input type="search" id="pp-search" placeholder="Search user, department, location, user ID…" value="${esc(state.pendingPagesSearch || '')}">
      <select id="pp-dept"><option value="">All departments</option>${depts.map(d => `<option value="${esc(d)}" ${deptSel === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Pending User ID</th>
            <th>Pending With User</th>
            <th>Department</th>
            <th>Location</th>
            <th class="num">Pending Files</th>
            <th>Assigned Date</th>
            <th>Last Change Date</th>
            <th>Pending Duration</th>
            <th class="num">Total Pending Pages</th>
          </tr>
        </thead>
        <tbody>
          ${rows.length ? rows.map(r => `<tr class="row-click" data-drill-user="${esc(r.pendingWithUser)}" title="Click to view pending files for ${esc(r.pendingWithUser)}">
            <td>${esc(r.pendingUserId)}</td>
            <td><b class="link-button">${esc(r.pendingWithUser)}</b></td>
            <td>${esc(r.departmentName)}</td>
            <td>${esc(r.location || '—')}</td>
            <td class="num">${fmt(r.pendingFilesCount)}</td>
            <td>${esc(r.assignedDate)}</td>
            <td>${esc(r.lastChangeDate)}</td>
            <td>${ageBadge(r.daysPending)}</td>
            <td class="num"><b>${fmt(r.totalPendingPageCount)}</b></td>
          </tr>`).join('') : `<tr><td colspan="9" class="empty">No users currently have pending pages with page count &gt; 0.</td></tr>`}
        </tbody>
      </table>
    </div>
    <div class="table-foot"><span>Showing ${rows.length} of ${allRows.length} users</span><span>Updated ${timeAgo(data.generatedAt)}</span></div>
  </section>`;
}

function pendingFilesPage() {
  const data = state.pendingFiles || { files: [], totalFiles: 0, withPagesCount: 0, totalPages: 0 };
  const allFiles = data.files || [];
  const depts = [...new Set(allFiles.flatMap(f => [f.departmentName, f.documentDepartment]).filter(v => v && v !== '—'))].sort();
  const q = (state.pendingFilesSearch || '').trim().toLowerCase();
  const deptSel = state.pendingFilesDept || '';
  const userSel = state.pendingFilesUser || '';
  const mineScope = detailScope() === 'mine';
  const scopeAttr = mineScope ? ' data-scope="mine"' : '';

  const rows = allFiles.filter(f => {
    if (!(f.pageCount > 0)) return false;
    if (deptSel && f.departmentName !== deptSel && f.documentDepartment !== deptSel) return false;
    if (userSel && f.pendingWithUser !== userSel) return false;
    if (q && ![f.mOid, f.fileName, f.folderName, f.documentDepartment, f.departmentName, f.pendingWithUser, f.location, f.assignedDate].some(v => String(v || '').toLowerCase().includes(q))) return false;
    return true;
  });
  const totalPendingPages = rows.reduce((s, f) => s + f.pageCount, 0);
  // Folder-wise split of the pending pages: e.g. 28 pages = Folder A (14) + Folder B (14)
  const folderMap = new Map();
  for (const f of rows) {
    const key = `${f.folderName || '—'}|||${f.pendingWithUser}|||${f.departmentName}`;
    const g = folderMap.get(key) || { folder: f.folderName || '—', user: f.pendingWithUser, dept: f.departmentName, docDept: f.documentDepartment, location: f.location, files: 0, pages: 0, since: f.assignedDate, sinceIso: f.assignedIso || '', days: 0 };
    g.files += 1; g.pages += f.pageCount;
    if (f.assignedIso && (!g.sinceIso || f.assignedIso < g.sinceIso)) { g.sinceIso = f.assignedIso; g.since = f.assignedDate; }
    g.days = Math.max(g.days, f.daysPending);
    folderMap.set(key, g);
  }
  const folders = [...folderMap.values()].sort((a, b) => b.pages - a.pages);
  const folderSection = `<section class="panel">
    <div class="panel-head"><div><h2>Pending Pages by Folder</h2><p>${fmt(totalPendingPages)} pending pages grouped by folder, showing assigned user, department, pending since date, and page count</p></div></div>
    <div class="table-wrap"><table><thead><tr><th>Folder Name</th><th>Pending With User</th><th>User Dept</th><th>Document Dept</th><th>Location</th><th class="num">Files</th><th>Pending Since</th><th>Pending Till Now</th><th class="num">Pending Pages</th></tr></thead><tbody>
    ${folders.length ? folders.map(g => `<tr><td><span class="folder-pill">${ic('folder', 14)} ${esc(g.folder)}</span></td><td><b>${esc(g.user)}</b></td><td>${esc(g.dept)}</td><td>${esc(g.docDept)}</td><td>${esc(g.location || '—')}</td><td class="num">${fmt(g.files)}</td><td>${esc(g.since)}</td><td>${ageBadge(g.days)}</td><td class="num"><b>${fmt(g.pages)}</b></td></tr>`).join('') + `<tr class="total-row"><td colspan="8"><b>Total</b></td><td class="num"><b>${fmt(totalPendingPages)}</b></td></tr>` : '<tr><td colspan="9" class="empty">No pending pages right now.</td></tr>'}
    </tbody></table></div></section>`;

  return `${head(mineScope ? `My Pending Files — ${esc(state.user.username)}` : 'Pending Files — Folder, Department & Assignment Details', 'Only files that have pending pages (PAGE_COUNT > 0): folder, pages, user, department and since when it is pending.', `<button class="secondary" data-page="${mineScope ? 'department' : 'reports'}">${ic('arrowL', 16)} Back to ${mineScope ? 'Department Wise Record' : 'Progress Report'}</button><button class="primary" data-page="pending-pages"${scopeAttr}>User Summary →</button>`)}
  <div class="stat-grid">
    ${stat('Pending Pages', fmt(totalPendingPages), 'Sum of pending page counts', '◷', '#fff3df', { page: 'pending-pages', scope: mineScope ? 'mine' : '' })}
    ${stat('Pending Files', fmt(rows.length), 'Files having pending pages', '▧', '#f8eafa')}
    ${stat('Folders', fmt(new Set(rows.map(f => f.folderName)).size), 'Folders with pending pages', '▤', '#eaf3ff')}
    ${stat('Departments Involved', fmt(depts.length), 'Across pending files', '⌖', '#e5f6f0')}
  </div>
  ${folderSection}
  <section class="panel">
    <div class="panel-head">
      <div><h2>Pending Files List</h2><p>Each file with its folder, pages, assigned user, department, assigned date and pending duration</p></div>
      <div class="head-actions">
        ${userSel ? `<button class="secondary small" id="clear-pf-user">User: ${esc(userSel)} ✕</button>` : ''}
        <button class="secondary small" id="refresh-pending-files">${ic('refresh', 15)} Refresh</button>
      </div>
    </div>
    <div class="table-tools">
      <input type="search" id="pf-search" placeholder="Search file ID, file name, folder, department, user…" value="${esc(state.pendingFilesSearch || '')}">
      <select id="pf-dept"><option value="">All departments</option>${depts.map(d => `<option value="${esc(d)}" ${deptSel === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>File ID</th>
            <th>Pending File Name / Subject</th>
            <th>Folder Name</th>
            <th>Document Dept</th>
            <th>User Dept</th>
            <th>Pending With User</th>
            <th>Location</th>
            <th>Assigned Date</th>
            <th>Pending Till Now</th>
            <th class="num">Page Count</th>
          </tr>
        </thead>
        <tbody>
          ${rows.length ? rows.map(f => `<tr>
            <td><code>${esc(f.mOid)}</code></td>
            <td title="${esc(f.fileName)}"><b>${esc(f.fileName)}</b></td>
            <td><span class="folder-pill">${ic('folder', 14)} ${esc(f.folderName || '—')}</span></td>
            <td>${esc(f.documentDepartment || '—')}</td>
            <td>${esc(f.departmentName || '—')}</td>
            <td>${esc(f.pendingWithUser || '—')}</td>
            <td>${esc(f.location || '—')}</td>
            <td>${esc(f.assignedDatetime || f.assignedDate)}</td>
            <td>${ageBadge(f.daysPending)}</td>
            <td class="num"><b>${fmt(f.pageCount)}</b></td>
          </tr>`).join('') : `<tr><td colspan="10" class="empty">No pending files match the selected filter.</td></tr>`}
        </tbody>
      </table>
    </div>
    <div class="table-foot"><span>Showing ${rows.length} pending files · ${fmt(totalPendingPages)} pages</span><span>Updated ${timeAgo(data.generatedAt)}</span></div>
  </section>`;
}

function archivedPagesPage() {
  const d = state.archiveBreakdown || { totalPages: 0, totalFiles: 0, departmentCount: 0, folderCount: 0, userCount: 0, byDepartment: [], byFolder: [], byUser: [] };
  const tab = state.archiveTab || 'dept';
  const q = (state.archiveSearch || '').trim().toLowerCase();
  const totalPages = Math.max(1, Number(d.totalPages) || 0);

  let tableHtml = '';
  if (tab === 'dept') {
    const rows = (d.byDepartment || []).filter(r => !q || String(r.department).toLowerCase().includes(q));
    tableHtml = `<div class="table-wrap"><table><thead><tr><th>Department</th><th class="num">Folders</th><th class="num">Archived Files</th><th class="num">Archived Pages</th><th>Share</th></tr></thead><tbody>${rows.length ? rows.map(r => {
      const pct = Math.round((r.pages / totalPages) * 1000) / 10;
      return `<tr class="row-click" data-open-dept="${esc(r.department)}" title="Click to open records of ${esc(r.department)}"><td><b class="link-button">${esc(r.department)}</b></td><td class="num">${fmt(r.folderCount)}</td><td class="num">${fmt(r.files)}</td><td class="num"><b>${fmt(r.pages)}</b></td><td style="min-width:140px"><div class="progress-wrap"><div class="progress"><i style="width:${Math.min(100, pct)}%"></i></div><span>${pct}%</span></div></td></tr>`;
    }).join('') : '<tr><td colspan="5" class="empty">No departments match this filter.</td></tr>'}</tbody></table></div>`;
  } else if (tab === 'folder') {
    const rows = (d.byFolder || []).filter(r => !q || String(r.folder).toLowerCase().includes(q) || String(r.department).toLowerCase().includes(q));
    tableHtml = `<div class="table-wrap"><table><thead><tr><th>Folder Name</th><th>Department</th><th>Date Range</th><th class="num">Archived Files</th><th class="num">Archived Pages</th></tr></thead><tbody>${rows.length ? rows.map(r => `<tr class="row-click" data-open-folder="${esc(r.folder)}" data-open-dept="${esc(r.department)}" title="Click to open records in folder ${esc(r.folder)}"><td><span class="folder-pill">${ic('folder', 14)} ${esc(r.folder)}</span></td><td>${esc(r.department)}</td><td>${esc(r.firstDate)} → ${esc(r.lastDate)}</td><td class="num">${fmt(r.files)}</td><td class="num"><b>${fmt(r.pages)}</b></td></tr>`).join('') : '<tr><td colspan="5" class="empty">No folders match this filter.</td></tr>'}</tbody></table></div>`;
  } else {
    const rows = (d.byUser || []).filter(r => !q || String(r.username).toLowerCase().includes(q) || String(r.department).toLowerCase().includes(q));
    tableHtml = `<div class="table-wrap"><table><thead><tr><th>Archive User</th><th>Department(s)</th><th class="num">Archived Files</th><th class="num">Archived Pages</th></tr></thead><tbody>${rows.length ? rows.map(r => `<tr class="row-click" data-open-user="${esc(r.username)}" title="Click to open records by ${esc(r.username)}"><td><b class="link-button">${esc(r.username)}</b></td><td>${esc(r.department)}</td><td class="num">${fmt(r.files)}</td><td class="num"><b>${fmt(r.pages)}</b></td></tr>`).join('') : '<tr><td colspan="4" class="empty">No users match this filter.</td></tr>'}</tbody></table></div>`;
  }

  const mineScope = detailScope() === 'mine';
  const scopeAttr = mineScope ? ' data-scope="mine"' : '';
  return `${head(mineScope ? `My Scanned Pages — ${esc(state.user.username)}` : 'Total Archived Pages — Complete Breakdown', mineScope ? `Only pages archived by ${esc(state.user.username)} (${esc(state.user.department || '')}), by department and folder.` : 'Explore total archived pages by department, folder name, and archiving user. Click any row to open its records.', `<button class="secondary" data-page="${mineScope ? 'department' : 'reports'}">${ic('arrowL', 16)} Back to ${mineScope ? 'Department Wise Record' : 'Progress Report'}</button><button class="primary" data-page="records"${scopeAttr}>${mineScope ? 'Open My Records →' : 'Open Full Archive →'}</button>`)}
  <div class="stat-grid">
    ${stat(mineScope ? 'My Scanned Pages' : 'Total Archived Pages', fmt(d.totalPages), d.mvBacked ? 'From Oracle Materialized View' : 'Live archive total', '▤', '#eaf3ff')}
    ${stat(mineScope ? 'My Scanned Documents' : 'Total Archived Files', fmt(d.totalFiles), 'Click to open Manga_All_Record', '▧', '#e5f6f0', { page: 'records', scope: mineScope ? 'mine' : '' })}
    ${stat('Departments', fmt(d.departmentCount), 'Departments with archived records', '⌖', '#f8eafa')}
    ${stat('Archive Folders', fmt(d.folderCount), 'Distinct folders archived', '◷', '#fff3df')}
  </div>
  <section class="panel">
    <div class="panel-head">
      <div><h2>Archived Pages Breakdown</h2><p>Switch tabs to inspect Department, Folder, or User totals — click any row to view matching files</p></div>
      <div class="head-actions"><button class="secondary small" id="refresh-archived-pages">${ic('refresh', 15)} Refresh</button></div>
    </div>
    <div class="table-tools">
      <input type="search" id="ab-search" placeholder="Search department, folder, or username…" value="${esc(state.archiveSearch || '')}">
      <div class="seg-pills">
        <button type="button" class="seg-btn ${tab === 'dept' ? 'active' : ''}" data-ab-tab="dept">Departments (${fmt(d.departmentCount)})</button>
        <button type="button" class="seg-btn ${tab === 'folder' ? 'active' : ''}" data-ab-tab="folder">Folders (${fmt((d.byFolder || []).length)})</button>
        <button type="button" class="seg-btn ${tab === 'user' ? 'active' : ''}" data-ab-tab="user">Users (${fmt(d.userCount)})</button>
      </div>
    </div>
    ${tableHtml}
    <div class="table-foot"><span>Click any row to open filtered Manga_All_Record</span><span>Updated ${timeAgo(d.generatedAt)}</span></div>
  </section>`;
}

function movementInput(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function movementsPage() {
  const editing = state.movements.find(m => Number(m.id) === Number(state.movementEditId));
  const input = editing || {};
  return `${head('File In And Out', 'Record file in/out times in the DATACENT FILE_TRACKING table.')}<section class="panel movement-form-panel"><div class="panel-head"><h2>File In And Out</h2></div><form id="movement-form" class="panel-body" data-id="${editing ? esc(editing.id) : ''}"><div class="form-grid"><div class="field"><label>User Name</label><input name="userName" maxlength="100" value="${esc(input.userName || state.user.username)}" ${state.user.role === 'Admin' ? '' : 'readonly'} placeholder="User Name"></div><div class="field"><label>File Name *</label><input name="fileName" maxlength="255" required value="${esc(input.fileName || '')}" placeholder="File Name"></div><div class="field"><label>File Time In</label><input name="fileTimeIn" type="datetime-local" value="${esc(movementInput(input.fileTimeIn))}" aria-label="File Time In"></div><div class="field"><label>File Time Out</label><input name="fileTimeOut" type="datetime-local" value="${esc(movementInput(input.fileTimeOut))}" aria-label="File Time Out"></div><div class="field"><label>Page Count</label><input name="pageCount" type="number" min="0" step="1" value="${input.pageCount ?? ''}" placeholder="Page Count"></div><div class="field"><label>File Handover</label><input name="handover" maxlength="100" value="${esc(input.handover || '')}" placeholder="File Handover"></div><div class="field"><label>Remarks</label><textarea name="remarks" rows="2" maxlength="255" placeholder="Remarks">${esc(input.remarks || '')}</textarea></div></div>${state.movementSupportsRemarks ? '' : '<div class="schema-note">This DATACENT FILE_TRACKING table currently has no REMARKS column; remarks cannot be saved until the table schema matches your export.</div>'}<div class="modal-actions"><button type="button" class="secondary" data-action="cancel-movement" ${editing ? '' : 'hidden'}>Cancel</button><button type="button" class="secondary" data-action="movement-update-list">File Time In And Out Update</button><button class="primary">${editing ? 'Save Changes' : 'Create'}</button></div></form></section><div id="movement-history">${panel('Existing FILE_TRACKING records', `<div class="table-wrap"><table><thead><tr><th>User Name</th><th>File Name</th><th>File Time In</th><th>File Time Out</th><th>Page Count</th><th>File Handover</th><th>Remarks</th><th>Update</th></tr></thead><tbody>${state.movements.map(m => `<tr><td>${esc(m.username || '—')}</td><td>${esc(m.fileName)}</td><td>${esc(m.fileTimeIn ? new Date(m.fileTimeIn).toLocaleString() : '—')}</td><td>${esc(m.fileTimeOut ? new Date(m.fileTimeOut).toLocaleString() : '—')}</td><td>${fmt(m.pageCount)}</td><td>${esc(m.handover || '—')}</td><td>${esc(m.remarks || '—')}</td><td><button class="link-button" data-action="edit-movement" data-id="${esc(m.id)}">Edit</button>${state.user.role === 'Admin' ? ` · <button class="link-button" data-action="delete-movement" data-id="${esc(m.id)}">Delete</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">No existing FILE_TRACKING records.</td></tr>'}</tbody></table></div><div class="table-foot">${state.movements.length} rows loaded from DATACENT.FILE_TRACKING</div>`)}</div>`;
}

function usersPage() {
  return `${head('Manga User Management', 'Manage accounts, roles, department access and per-tab user rights.', `<button class="primary" data-action="new-user">＋ Add user</button>`)}<div class="callout">The <b>MANGA_USERS</b> table supplies each account’s role and department. Click <b>Rights</b> on any user to customize per-tab access permissions.</div>${panel('Archive application users', `<div class="table-wrap"><table><thead><tr><th>Username</th>${state.live ? '' : '<th>Name</th>'}<th>Role</th><th>Department</th><th>Sub department</th><th>Location</th><th>Actions</th></tr></thead><tbody>${state.users.length ? state.users.map(u => `<tr><td>${esc(u.username)}</td>${state.live ? '' : `<td>${esc(u.name)}</td>`}<td><span class="badge ${u.role === 'Admin' ? 'admin' : ''}">${esc(u.role)}</span></td><td>${esc(u.department || '—')}</td><td>${esc(u.subDepartment || '—')}</td><td>${esc(u.location || '—')}</td><td><button class="link-button" data-action="edit-user" data-id="${u.id}">Edit</button> · <button class="link-button" data-action="user-rights" data-username="${esc(u.username)}" data-role="${esc(u.role)}">Rights</button> · <button class="link-button" data-action="delete-user" data-id="${u.id}">Delete</button></td></tr>`).join('') : '<tr><td colspan="6" class="empty">No users are currently stored in DATACENT.MANGA_USERS for this connection.</td></tr>'}</tbody></table></div><div class="table-foot"><span>${state.users.length} user accounts</span><span>Personal account: ${esc(state.user.username)}</span></div>`)}`;
}

// ---------- User Login Log (Admin Only), My Sign-in History & User Rights ----------
function fmtPkt(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return esc(iso);
  const pkt = new Date(d.getTime() + 5 * 60 * 60 * 1000);
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][pkt.getUTCMonth()];
  const dd = String(pkt.getUTCDate()).padStart(2, '0');
  const hh = String(pkt.getUTCHours()).padStart(2, '0');
  const mm = String(pkt.getUTCMinutes()).padStart(2, '0');
  return `${dd}-${mon}-${pkt.getUTCFullYear()} ${hh}:${mm}`;
}
function fmtDuration(ms) {
  if (ms == null || !Number.isFinite(ms)) return '—';
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}
function loginStatusBadge(st) {
  const map = {
    active: ['Active', 'st-active'],
    idle: ['Idle', 'st-idle'],
    signed_out: ['Signed out', 'st-out'],
    expired: ['Expired', 'st-out'],
    failed: ['Failed', 'st-fail'],
    blocked: ['Blocked (locked)', 'st-block']
  };
  const [label, cls] = map[st] || [st || 'Unknown', 'st-out'];
  return `<span class="lbadge ${cls}">${esc(label)}</span>`;
}
function login14Chart(daily) {
  const items = daily || [];
  if (!items.length) return '<div class="empty">No sign-in activity in the last 14 days.</div>';
  const max = Math.max(1, ...items.map(d => Math.max(d.success || 0, d.failed || 0)));
  const niceMax = Math.max(4, Math.ceil(max / 3) * 3);
  const ticks = [niceMax, Math.round(niceMax * 2 / 3), Math.round(niceMax / 3), 0];
  const shortDate = s => {
    const d = new Date(s + 'T00:00:00');
    return isNaN(d) ? s : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).replace(' ', '-');
  };
  return `<div class="lchart-box">
    <div class="lchart-y">${ticks.map(t => `<span>${t}</span>`).join('')}</div>
    <div class="lchart-bars">
      ${items.map(d => {
        const hs = d.success ? Math.max(4, (d.success / niceMax) * 100) : 0;
        const hf = d.failed ? Math.max(4, (d.failed / niceMax) * 100) : 0;
        return `<div class="lcb" title="${esc(shortDate(d.date))}: ${d.success} successful, ${d.failed} failed/blocked">
          <div class="lcb-pair">
            ${d.success ? `<i class="lcb-ok" style="height:${hs}%"></i>` : '<i class="lcb-empty"></i>'}
            ${d.failed ? `<i class="lcb-bad" style="height:${hf}%"></i>` : ''}
          </div>
          <span class="lcb-lab">${esc(shortDate(d.date))}</span>
        </div>`;
      }).join('')}
    </div>
  </div>
  <div class="lchart-leg"><span><i class="lcb-ok"></i>Successful</span><span><i class="lcb-bad"></i>Failed / blocked</span></div>`;
}

function getFilteredLoginLogs() {
  const data = state.loginLogs || { logs: [] };
  const f = state.loginLogFilters || {};
  const q = (f.search || '').trim().toLowerCase();
  return (data.logs || []).filter(l => {
    if (f.status && l.status !== f.status) return false;
    if (f.method && l.method !== f.method) return false;
    if (f.user && l.username !== f.user) return false;
    if (f.role && l.role !== f.role) return false;
    if (f.ip && l.ip !== f.ip) return false;
    if (f.dateFrom || f.dateTo) {
      const d = new Date(l.signInAt);
      const pktIso = isNaN(d) ? '' : new Date(d.getTime() + 5 * 3600000).toISOString().slice(0, 10);
      if (f.dateFrom && pktIso < f.dateFrom) return false;
      if (f.dateTo && pktIso > f.dateTo) return false;
    }
    if (q && ![l.username, l.displayName, l.role, l.method, l.status, l.ip, l.browser, l.os, l.failureReason].some(v => String(v || '').toLowerCase().includes(q))) return false;
    return true;
  });
}

function loginLogsPage() {
  if (state.user?.role !== 'Admin') {
    return `<section class="panel"><div class="empty">User Login Log is restricted to Administrator accounts.</div></section>`;
  }
  const d = state.loginLogs || { summary: {}, daily14: [], securityWatch: { lockedAccounts: [], failedByUsername: [], methodCounts: {} }, logs: [], filters: {} };
  const s = d.summary || {};
  const sw = d.securityWatch || { lockedAccounts: [], failedByUsername: [], methodCounts: {} };
  const flt = state.loginLogFilters || {};
  const opts = d.filters || { users: [], roles: [], ips: [], methods: [] };
  const rows = getFilteredLoginLogs();
  const maxFail = Math.max(1, ...(sw.failedByUsername || []).map(x => x.count));

  const watchHtml = `
    <div class="sw-body">
      ${(sw.lockedAccounts || []).length
        ? sw.lockedAccounts.map(a => `<div class="sw-lock-alert"><div>🔒 <b>${esc(a.username)}</b> locked after ${a.fails} failed attempts — unlocks ${esc(a.unlocksAt)}</div><button type="button" class="secondary small" data-unlock-user="${esc(a.username)}">Unlock</button></div>`).join('')
        : '<div class="sw-ok-box">No accounts are currently locked.</div>'}
      <div class="sw-sub">FAILED ATTEMPTS BY USERNAME (7 DAYS)</div>
      ${(sw.failedByUsername || []).length
        ? `<div class="sw-list">${sw.failedByUsername.map(x => `<div class="sw-row"><span class="sw-u">${esc(x.username)}</span><div class="sw-bar"><i style="width:${Math.max(10, (x.count / maxFail) * 100)}%"></i></div><b>${fmt(x.count)}</b></div>`).join('')}</div>`
        : '<div class="sw-muted">No failed sign-in attempts in the last 7 days.</div>'}
      <div class="sw-sub" style="margin-top:16px">SIGN-IN METHOD (7 DAYS)</div>
      <div class="sw-methods">
        ${Object.entries(sw.methodCounts || {}).length
          ? Object.entries(sw.methodCounts).map(([m, c]) => `<span class="sw-pill">${esc(m)}: <b>${fmt(c)}</b></span>`).join('')
          : '<span class="sw-pill">No sign-ins recorded yet</span>'}
      </div>
    </div>`;

  return `${head('User Login Log', 'Every sign-in, sign-out, failed attempt and session — times in Pakistan Standard Time (PKT) · lock after 5 failures for 15 min · session lifetime 12h', `<button class="secondary" data-action="my-history">${ic('clock', 16)} My sign-in history</button><button class="primary" id="refresh-login-logs">${ic('refresh', 16)} Refresh</button>`)}
  <div class="stat-grid">
    ${stat('Users Online Now', fmt(s.usersOnline), `${fmt(s.activeSessions)} active · ${fmt(s.idleSessions)} idle sessions`, '▤', '#e5f6f0')}
    ${stat('Sign-ins Today', fmt(s.signInsToday), `${fmt(s.distinctUsers7d)} different users in last 7 days`, '▧', '#eaf3ff')}
    ${stat('Failed Attempts Today', fmt(s.failedToday), `${fmt(s.lockedCount)} account(s) currently locked`, '⌖', '#fff3df')}
    ${stat('Avg. Session (7 Days)', fmtDuration(s.avgSessionMs || 0), 'From sign-in to sign-out / last activity', '◷', '#f8eafa')}
  </div>
  <div class="grid-2 login-mid">
    ${panel('Sign-ins — last 14 days', `<div class="panel-body">${login14Chart(d.daily14)}</div>`, 'Successful vs failed / blocked attempts per day')}
    ${panel('Security watch', watchHtml, 'Lockouts, failed attempts & sign-in methods')}
  </div>
  <section class="panel">
    <div class="table-tools login-search-bar">
      <input type="search" id="ll-search" placeholder="Search user, IP address, browser, failure reason…" value="${esc(flt.search || '')}">
      <button type="button" class="secondary small" id="ll-export-excel">${ic('download', 15)} Excel</button>
      <button type="button" class="secondary small" id="ll-export-pdf">${ic('doc', 15)} PDF</button>
      <button type="button" class="secondary small" id="ll-print">${ic('print', 15)} Print</button>
    </div>
    <div class="filter-card" style="padding-top:12px;padding-bottom:14px;border-bottom:1px solid var(--line)">
      <div class="filter-grid">
        <div class="field"><label>Status</label><select id="ll-status"><option value="">All</option><option value="active" ${flt.status === 'active' ? 'selected' : ''}>Active</option><option value="idle" ${flt.status === 'idle' ? 'selected' : ''}>Idle</option><option value="signed_out" ${flt.status === 'signed_out' ? 'selected' : ''}>Signed out</option><option value="expired" ${flt.status === 'expired' ? 'selected' : ''}>Expired</option><option value="failed" ${flt.status === 'failed' ? 'selected' : ''}>Failed</option><option value="blocked" ${flt.status === 'blocked' ? 'selected' : ''}>Blocked (locked)</option></select></div>
        <div class="field"><label>Method</label><select id="ll-method"><option value="">All</option>${(opts.methods || []).map(m => `<option value="${esc(m)}" ${flt.method === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></div>
        <div class="field"><label>User</label><select id="ll-user"><option value="">All</option>${(opts.users || []).map(u => `<option value="${esc(u)}" ${flt.user === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></div>
        <div class="field"><label>Role</label><select id="ll-role"><option value="">All</option>${(opts.roles || []).map(r => `<option value="${esc(r)}" ${flt.role === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
        <div class="field"><label>IP Address</label><select id="ll-ip"><option value="">All</option>${(opts.ips || []).map(ip => `<option value="${esc(ip)}" ${flt.ip === ip ? 'selected' : ''}>${esc(ip)}</option>`).join('')}</select></div>
        <div class="field"><label>Sign-in Date From</label><input type="date" id="ll-from" value="${esc(flt.dateFrom || '')}"></div>
        <div class="field"><label>To</label><input type="date" id="ll-to" value="${esc(flt.dateTo || '')}"></div>
        <div class="filter-actions" style="margin-top:0"><button type="button" class="secondary small" id="ll-reset">Reset</button></div>
      </div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Sign-in Time</th>
            <th>User</th>
            <th>Role</th>
            <th>Method</th>
            <th>Status</th>
            <th>Last Activity</th>
            <th>Signed Out / Ended</th>
            <th>Duration</th>
            <th>IP Address</th>
            <th>Browser / OS</th>
            <th class="no-print">Action</th>
          </tr>
        </thead>
        <tbody>
          ${rows.length ? rows.map(l => `<tr class="${(l.status === 'failed' || l.status === 'blocked') ? 'log-row-bad' : ''}">
            <td style="white-space:nowrap">${fmtPkt(l.signInAt)}</td>
            <td><b>${esc(l.displayName || l.username)}</b><div class="log-sub">${esc(l.username)}${l.isCurrentSession ? ' · <span class="this-sess">this session</span>' : ''}${l.failureReason ? ` · ${esc(l.failureReason)}` : ''}</div></td>
            <td>${esc(l.role || '—')}</td>
            <td>${esc(l.method || '—')}</td>
            <td>${loginStatusBadge(l.status)}</td>
            <td style="white-space:nowrap">${fmtPkt(l.lastActivityAt)}</td>
            <td style="white-space:nowrap">${fmtPkt(l.signedOutAt)}</td>
            <td style="white-space:nowrap">${fmtDuration(l.durationMs)}</td>
            <td><code>${esc(l.ip || '—')}</code></td>
            <td style="white-space:nowrap">${esc(l.browser || '—')} · ${esc(l.os || '—')}</td>
            <td class="no-print" style="white-space:nowrap">${(l.status === 'active' || l.status === 'idle') ? `<button class="btn-signout" type="button" data-signout-id="${esc(l.id)}" data-signout-user="${esc(l.username)}" data-signout-self="${l.isCurrentSession ? '1' : ''}">Sign out</button>` : '<span class="muted">—</span>'}</td>
          </tr>`).join('') : '<tr><td colspan="11" class="empty">No sign-in records match these filters.</td></tr>'}
        </tbody>
      </table>
    </div>
    <div class="table-foot"><span>Showing ${rows.length} of ${(d.logs || []).length} log entries (PKT)</span><span>Admin-only security audit log</span></div>
  </section>`;
}

function wireLoginLogs() {
  if (state.page !== 'login-logs') return;
  const repaint = async () => { const m = document.querySelector('#main'); if (m) await paintPage(m); };
  const setF = (k, v) => { state.loginLogFilters = { ...(state.loginLogFilters || {}), [k]: v }; };
  document.querySelector('#refresh-login-logs')?.addEventListener('click', async () => {
    state.loginLogs = await request('/api/login-logs');
    await repaint();
    toast('Login logs refreshed.');
  });
  document.querySelector('#ll-search')?.addEventListener('input', e => {
    setF('search', e.target.value);
    repaint().then(() => { const el = document.querySelector('#ll-search'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } });
  });
  [['#ll-status', 'status'], ['#ll-method', 'method'], ['#ll-user', 'user'], ['#ll-role', 'role'], ['#ll-ip', 'ip'], ['#ll-from', 'dateFrom'], ['#ll-to', 'dateTo']].forEach(([sel, key]) => {
    document.querySelector(sel)?.addEventListener('change', e => { setF(key, e.target.value); repaint(); });
  });
  document.querySelector('#ll-reset')?.addEventListener('click', () => { state.loginLogFilters = {}; repaint(); });
  document.querySelectorAll('[data-unlock-user]').forEach(btn => btn.addEventListener('click', async () => {
    const uname = btn.dataset.unlockUser;
    await request('/api/login-logs/unlock', { method: 'POST', body: JSON.stringify({ username: uname }) });
    state.loginLogs = await request('/api/login-logs');
    await repaint();
    toast(`Unlocked account: ${uname}`);
  }));
  document.querySelectorAll('[data-signout-id]').forEach(btn => btn.addEventListener('click', async () => {
    const logId = btn.dataset.signoutId;
    const uname = btn.dataset.signoutUser || 'this user';
    const isSelf = btn.dataset.signoutSelf === '1';
    if (!confirm(isSelf ? 'Sign out your own current session?' : `Force sign out ${uname}'s active session?`)) return;
    btn.disabled = true;
    try {
      const res = await request('/api/login-logs/signout', { method: 'POST', body: JSON.stringify({ logId }) });
      if (res.selfSignedOut) {
        state.user = null;
        state.csrf = null;
        render();
        return;
      }
      state.loginLogs = await request('/api/login-logs');
      await repaint();
      toast(`Signed out ${uname}.`);
    } catch (err) {
      btn.disabled = false;
      toast(err.message || 'Could not sign out session.', 'err');
    }
  }));
  document.querySelector('#ll-export-excel')?.addEventListener('click', () => {
    const rows = getFilteredLoginLogs();
    const cols = ['Sign-in Time (PKT)', 'Display Name', 'Username', 'Role', 'Method', 'Status', 'Last Activity', 'Signed Out', 'Duration', 'IP Address', 'Browser', 'OS', 'Reason'];
    const lines = [cols.join(','), ...rows.map(l => [fmtPkt(l.signInAt), l.displayName, l.username, l.role, l.method, l.status, fmtPkt(l.lastActivityAt), fmtPkt(l.signedOutAt), fmtDuration(l.durationMs), l.ip, l.browser, l.os, l.failureReason || ''].map(csvEscape).join(','))];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'manga-archive-login-log.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Login log exported to Excel CSV.');
  });
  const doPrint = () => window.print();
  document.querySelector('#ll-export-pdf')?.addEventListener('click', doPrint);
  document.querySelector('#ll-print')?.addEventListener('click', doPrint);
}

async function openMySignInHistory() {
  try {
    const r = await request('/api/my-login-history');
    const rows = r.history || [];
    const body = `<p class="modal-sub">Your last 25 sign-in attempts (PKT). If you see one you don't recognise, change your password and inform IT.</p>
      <div class="table-wrap" style="border:1px solid var(--line);border-radius:12px">
        <table>
          <thead><tr><th>Sign-in</th><th>Status</th><th>Duration</th><th>IP Address</th><th>Browser / OS</th></tr></thead>
          <tbody>
            ${rows.length ? rows.map(l => `<tr class="${(l.status === 'failed' || l.status === 'blocked') ? 'log-row-bad' : ''}">
              <td style="white-space:nowrap">${fmtPkt(l.signInAt)}${l.isCurrentSession ? ' <span class="this-sess">this session</span>' : ''}</td>
              <td>${loginStatusBadge(l.status)}</td>
              <td>${fmtDuration(l.durationMs)}</td>
              <td><code>${esc(l.ip || '—')}</code></td>
              <td>${esc(l.browser || '—')} · ${esc(l.os || '—')}</td>
            </tr>`).join('') : '<tr><td colspan="5" class="empty">No sign-in history recorded yet.</td></tr>'}
          </tbody>
        </table>
      </div>`;
    showModal('My sign-in history', body);
    document.querySelector('.modal')?.classList.add('modal-wide');
  } catch (err) {
    toast(err.message || 'Could not load sign-in history.', true);
  }
}

const LEVEL_LABEL = { none: 'No access', view: 'View only', edit: 'Add & Edit', full: 'Full (incl. delete)' };

async function openUserRightsModal(username, role) {
  try {
    const data = await request(`/api/user-rights/${encodeURIComponent(username)}?role=${encodeURIComponent(role || 'User')}`);
    const current = { ...data.effective };
    const defaults = data.defaults || {};
    const modules = data.modules || [];
    const isTargetAdmin = String(data.role || 'User').toUpperCase() === 'ADMIN';

    const renderRightsBody = () => {
      const diffCount = modules.filter(m => !(m.adminOnly && !isTargetAdmin) && current[m.key] !== defaults[m.key]).length;
      const rowsHtml = modules.map(m => {
        const lockedAdminOnly = m.adminOnly && !isTargetAdmin;
        const val = lockedAdminOnly ? 'none' : (current[m.key] || defaults[m.key] || 'none');
        const def = defaults[m.key] || 'none';
        const isCust = !lockedAdminOnly && val !== def;
        const cell = lvl => {
          if (lockedAdminOnly && lvl !== 'none') return '<td class="r-cell muted">—</td>';
          if (!m.levels.includes(lvl)) return '<td class="r-cell muted">—</td>';
          return `<td class="r-cell"><input type="radio" name="right_${esc(m.key)}" value="${lvl}" ${val === lvl ? 'checked' : ''} ${lockedAdminOnly ? 'disabled' : ''}></td>`;
        };
        return `<tr class="${isCust ? 'r-custom-row' : ''}">
          <td><b>${esc(m.label)}</b><div class="log-sub">${esc(m.desc)}${lockedAdminOnly ? ' (Admin role only)' : ''}</div></td>
          ${cell('none')}${cell('view')}${cell('edit')}${cell('full')}
          <td style="white-space:nowrap"><span class="r-def">${esc(LEVEL_LABEL[def] || def)}</span>${isCust ? ' <span class="r-cust-tag">customised</span>' : ''}</td>
        </tr>`;
      }).join('');
      return `
        <p class="modal-sub">Role: <b>${esc(data.role)}</b>. Choose what this user may do on each tab. Changes apply immediately.</p>
        <div class="r-quick-bar">
          <div class="r-quick-pills">
            <span class="r-quick-lab">QUICK SET ALL:</span>
            <button type="button" class="seg-btn" data-quick-right="none">No access</button>
            <button type="button" class="seg-btn" data-quick-right="view">View only</button>
            <button type="button" class="seg-btn" data-quick-right="edit">Add &amp; Edit</button>
            <button type="button" class="seg-btn" data-quick-right="full">Full (incl. delete)</button>
          </div>
          <span class="r-diff">${diffCount} tab(s) differ from the role default</span>
        </div>
        <div class="table-wrap" style="border:1px solid var(--line);border-radius:12px">
          <table class="rights-table">
            <thead>
              <tr>
                <th>Tab / Module</th>
                <th class="r-cell">No Access<small>Tab hidden</small></th>
                <th class="r-cell">View Only<small>Read &amp; export</small></th>
                <th class="r-cell">Add &amp; Edit<small>Add &amp; update</small></th>
                <th class="r-cell">Full (Incl. Delete)<small>Add, update &amp; delete</small></th>
                <th>Role Default</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <div class="r-foot">
          <button type="button" class="secondary small" id="rights-reset">${ic('refresh', 15)} Reset to role defaults</button>
          <div class="r-foot-r">
            <button type="button" class="secondary small" data-action="close-modal">Cancel</button>
            <button type="button" class="primary small" id="rights-save">Save rights</button>
          </div>
        </div>`;
    };

    showModal(`User rights — ${esc(username)} (${esc(data.role)})`, renderRightsBody());
    const modal = document.querySelector('.modal');
    modal?.classList.add('modal-xl');

    const wireRightsInside = () => {
      const bodyEl = modal?.querySelector('.modal-body');
      if (!bodyEl) return;
      bodyEl.querySelectorAll('input[type="radio"]').forEach(inp => inp.addEventListener('change', () => {
        const key = inp.name.replace(/^right_/, '');
        current[key] = inp.value;
        bodyEl.innerHTML = renderRightsBody();
        wireRightsInside();
      }));
      bodyEl.querySelectorAll('[data-quick-right]').forEach(btn => btn.addEventListener('click', () => {
        const target = btn.dataset.quickRight;
        const order = ['none', 'view', 'edit', 'full'];
        const targetIdx = order.indexOf(target);
        for (const m of modules) {
          if (m.adminOnly && !isTargetAdmin) continue;
          let picked = 'none';
          for (let i = targetIdx; i >= 0; i--) {
            if (m.levels.includes(order[i])) { picked = order[i]; break; }
          }
          current[m.key] = picked;
        }
        bodyEl.innerHTML = renderRightsBody();
        wireRightsInside();
      }));
      bodyEl.querySelector('#rights-reset')?.addEventListener('click', () => {
        Object.assign(current, defaults);
        bodyEl.innerHTML = renderRightsBody();
        wireRightsInside();
      });
      bodyEl.querySelector('[data-action="close-modal"]')?.addEventListener('click', () => document.querySelector('.modal-backdrop')?.remove());
      bodyEl.querySelector('#rights-save')?.addEventListener('click', async () => {
        await request(`/api/user-rights/${encodeURIComponent(username)}`, { method: 'PUT', body: JSON.stringify({ role: data.role, rights: current }) });
        if (state.user && state.user.username.toLowerCase() === username.toLowerCase()) {
          state.user.rights = { ...current };
        }
        document.querySelector('.modal-backdrop')?.remove();
        toast(`Saved rights for ${username}.`);
      });
    };
    wireRightsInside();
  } catch (err) {
    toast(err.message || 'Could not load user rights.', true);
  }
}

function departmentPage() {
  const s = state.live ? (state.departmentSummary || {}) : (state.summary || {});
  const isAdmin = state.user.role === 'Admin', mine = s.currentUser || {};
  const dept = isAdmin ? (mine.byDept || {}) : (s.byDept || {});
  const users = isAdmin ? { [state.user.username]: Number(mine.archivedPages) || 0 } : (s.byUser || {});
  const totalPages = isAdmin ? (Number(mine.archivedPages) || 0) : (Number(s.archivedPages) || Object.values(dept).reduce((a, b) => a + Number(b || 0), 0));
  const archivedFiles = isAdmin ? (Number(mine.archivedFiles) || 0) : Number(s.archivedFiles) || 0;
  const pendingFiles = isAdmin ? (Number(mine.pendingFiles) || 0) : Number(s.pendingFiles) || 0;
  const pendingPages = isAdmin ? (Number(mine.pendingPages) || 0) : Number(s.pendingPages) || 0;
  const userScope = isAdmin ? state.user.username : (state.user.department || 'Assigned department');
  const deptRows = Object.entries(dept).sort((a, b) => Number(b[1]) - Number(a[1])).map(([name, pages]) => `<tr><td>${esc(name)}</td><td>${fmt(pages)}</td></tr>`).join('') || '<tr><td colspan="2" class="empty">No department totals available for this user.</td></tr>';
  const userRows = Object.entries(users).sort((a, b) => Number(b[1]) - Number(a[1])).map(([username, pages]) => `<tr><td>${esc(username)}</td><td>${esc(isAdmin ? state.user.department || '—' : (s.userDepartments?.[username] || []).join(', ') || state.users.find(u => u.username === username)?.department || state.user.department || '—')}</td><td>${fmt(pages)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">No user-wise totals available.</td></tr>';
  return `${head('Department wise record', isAdmin ? 'Showing only your own archive records in this section. Other sections retain your all-department Admin access.' : `Your department: ${userScope}. User-wise totals are shown within this department.`)}${panel(isAdmin ? 'Your record summary' : 'Department record summary', `<div class="stat-grid">${stat('SCANNED PAGES', fmt(totalPages), `${esc(state.user.username)} · ${esc(state.user.department || '')}`, '▤', '#e5f6f0', { page: 'archived-pages', scope: 'mine' })}${stat('SCANNED DOCUMENT', fmt(archivedFiles), 'Your archived documents', '▧', '#eaf3ff', { page: 'records', scope: 'mine' })}${stat('UNDER PROGRESS', fmt(pendingFiles), fmt(pendingPages) + ' pages pending', '◷', '#fff5e0', { page: 'pending-files', scope: 'mine' })}</div>`)}${panel(isAdmin ? 'Your department totals' : 'Department page totals', `<div class="table-wrap"><table><thead><tr><th>Department</th><th>Page count for ${isAdmin ? 'your records' : 'department'}</th></tr></thead><tbody>${deptRows}</tbody></table></div>`)}${panel(isAdmin ? 'Your user-wise total' : 'User-wise totals in your department', `<div class="table-wrap"><table><thead><tr><th>Username</th><th>Department</th><th>Total pages</th></tr></thead><tbody>${userRows}</tbody></table></div>`)}<div class="footer">${isAdmin ? 'This section is limited to your own username; Admin access elsewhere is unchanged.' : 'Showing department and user totals within your assigned department.'}</div>`;
}

function searchRowsTable(rows) {
  const body = rows.map(r => `<tr><td><a class="link-button" href="${esc(r.archiveUrl || '#')}" target="_blank" rel="noopener">[View]</a></td><td>${esc(r.folder || '—')}</td><td title="${esc(r.subject)}">${esc(r.subject)}</td><td>${esc(r.reference || r.id || '—')}</td><td>${dateFmt(r.date)}</td><td>${esc(r.department || '—')}</td><td>${esc(r.userLocation || r.location || '—')}</td><td><a class="link-button" href="${esc(r.archiveUrl || '#')}" target="_blank" rel="noopener">[View]</a></td></tr>`).join('') || '<tr><td colspan="8" class="empty">No archive records match this search.</td></tr>';
  return `<section class="panel"><div class="table-wrap"><table><thead><tr><th>View</th><th>Folder</th><th>Subject</th><th>Reference</th><th>Date</th><th>Department</th><th>Location</th><th>View</th></tr></thead><tbody>${body}</tbody></table></div><div class="table-foot"><span>${state.hasMore ? 'At least ' + fmt(state.recordTotal) + ' records match · keep paging' : 'Search count: ' + fmt(state.recordTotal)}</span><div class="pager"><button class="secondary small" data-action="page-prev">← Previous</button><button class="secondary small" data-action="page-next">Next →</button></div></div></section>`;
}

function searchPage() {
  return `${head('Extended Search', 'Search real archive records by department, location, text and date range.')}${panel('Manga Archive Search', `<div class="panel-body"><div class="filter-grid"><div class="field"><label>Department</label><select id="filter-department"><option value="">All departments</option>${(state.summary?.departments || []).map(d => `<option value="${esc(d)}" ${state.filters.department === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></div><div class="field"><label>Location</label><select id="filter-location"><option value="">All locations</option>${(state.summary?.locations || []).map(d => `<option value="${esc(d)}" ${state.filters.location === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></div><div class="field"><label>Search</label><input id="record-search" placeholder="Subject, folder, reference or username" value="${esc(state.filters.search || '')}"></div><div class="field"><label>From date</label><input id="filter-date-from" type="date" value="${esc(state.filters.dateFrom || '')}"></div><div class="field"><label>To date</label><input id="filter-date-to" type="date" value="${esc(state.filters.dateTo || '')}"></div><div class="filter-actions"><button class="primary small" data-action="apply-filters">SEARCH ⌕</button><button class="secondary small" data-action="clear-filters">CANCEL</button></div></div><div style="margin-top:20px;font-size:18px;font-weight:800">SEARCH COUNT: (${fmt(state.recordTotal)})</div></div>`)}<div class="head-actions" style="justify-content:space-between;margin-bottom:12px"><button class="primary small" data-action="refresh">↻ REFRESH SEARCH RESULT</button><button class="primary small" data-action="clear-filters">CLEAR SEARCH RESULT</button></div>${searchRowsTable(state.records)}`;
}

function showModal(title, body) {
  document.querySelector('.modal-backdrop')?.remove();
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  back.innerHTML = `<section class="modal"><div class="modal-head"><h2>${title}</h2><button class="close-button" data-action="close-modal" aria-label="Close">×</button></div><div class="modal-body">${body}</div></section>`;
  document.body.append(back);
  back.addEventListener('click', e => { if (e.target === back) back.remove(); });
  if (state.live && title.includes('archive user')) back.querySelector('[name="name"]')?.closest('.field')?.remove();
  decorateButtons(back);
  wireModal(back);
}

function wireModal(back) {
  back.querySelectorAll('[data-action]').forEach(el => el.addEventListener('click', async e => { e.preventDefault(); try { await action(el.dataset.action, el); } catch (err) { toast(err.message, true); } }));
  back.querySelector('#import-csv-file')?.addEventListener('change', async e => { const file = e.target.files?.[0]; if (file) back.querySelector('[name="csv"]').value = await file.text(); });
  back.querySelector('#record-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.currentTarget, id = form.dataset.id, edit = !!id, data = Object.fromEntries(new FormData(form));
    data.pageCount = Number(data.pageCount) || 0;
    try {
      await request(edit ? `/api/records/${id}` : '/api/records', { method: edit ? 'PUT' : 'POST', body: JSON.stringify(data) });
      back.remove(); toast(edit ? 'Archive record updated.' : 'Archive record created.'); await render();
    } catch (err) { toast(err.message, true); }
  });
  back.querySelector('#user-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.currentTarget, id = form.dataset.id, data = Object.fromEntries(new FormData(form));
    if (!data.password) delete data.password;
    try {
      await request(id ? `/api/users/${id}` : '/api/users', { method: id ? 'PUT' : 'POST', body: JSON.stringify(data) });
      back.remove(); toast(id ? 'User account updated.' : 'User account created.'); await render();
    } catch (err) { toast(err.message, true); }
  });
  back.querySelector('#import-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const csv = new FormData(e.currentTarget).get('csv');
    try {
      const r = await request('/api/import/csv', { method: 'POST', body: JSON.stringify({ csv }) });
      back.remove(); toast(`${fmt(r.imported)} archive records imported.`); await render();
    } catch (err) { toast(err.message, true); }
  });
  back.querySelector('#password-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try { await request('/api/account/password', { method: 'POST', body: JSON.stringify(data) }); back.remove(); toast('Password changed.'); }
    catch (err) { toast(err.message, true); }
  });
}

function recordForm(record = {}) {
  const edit = !!record.id;
  return `<form id="record-form" data-id="${record.id || ''}"><div class="form-grid"><div class="field wide"><label>Subject *</label><input name="subject" required maxlength="1000" value="${esc(record.subject || '')}"></div><div class="field"><label>Date</label><input name="date" type="date" value="${esc(record.date || '')}"></div><div class="field"><label>Folder</label><input name="folder" value="${esc(record.folder || '')}"></div><div class="field"><label>From</label><input name="from" value="${esc(record.from || '')}"></div><div class="field"><label>Page count</label><input name="pageCount" type="number" min="0" value="${Number(record.pageCount) || 0}"></div><div class="field"><label>Department</label><input name="department" value="${esc(record.department || state.user.department || '')}"></div><div class="field"><label>Sub department / section</label><input name="subDepartment" value="${esc(record.subDepartment || '')}"></div><div class="field"><label>Location</label><input name="location" value="${esc(record.location || state.user.location || '')}"></div><div class="field"><label>Username</label><input name="username" value="${esc(record.username || state.user.username)}"></div><div class="field"><label>Status</label><select name="status"><option value="archived" ${record.status !== 'pending' ? 'selected' : ''}>Archived</option><option value="pending" ${record.status === 'pending' ? 'selected' : ''}>Pending</option></select></div><div class="field"><label>Reference</label><input name="reference" value="${esc(record.reference || '')}"></div></div><div class="modal-actions"><button type="button" class="secondary" data-action="close-modal">Cancel</button><button class="primary">${edit ? 'Save changes' : 'Create record'}</button></div></form>`;
}

function userForm(user = {}) {
  const edit = !!user.id;
  return `${state.live ? '<div class="callout">Login passwords are verified by company LDAP. This form only manages the matching MANGA_USERS role and department access.</div>' : ''}<form id="user-form" data-id="${user.id || ''}"><div class="form-grid"><div class="field"><label>Username *</label><input name="username" required value="${esc(user.username || '')}"></div><div class="field"><label>Display name</label><input name="name" value="${esc(user.name || '')}"></div><div class="field"><label>Role</label><select name="role"><option ${user.role !== 'Admin' ? 'selected' : ''}>User</option><option ${user.role === 'Admin' ? 'selected' : ''}>Admin</option></select></div><div class="field"><label>Department</label><input name="department" value="${esc(user.department || '')}"></div><div class="field"><label>Sub department</label><input name="subDepartment" value="${esc(user.subDepartment || '')}"></div><div class="field"><label>Location</label><input name="location" value="${esc(user.location || '')}"></div>${state.live ? '' : `<div class="field wide"><label>${edit ? 'Reset password (leave blank to keep current)' : 'Password (at least 8 characters)'}</label><input name="password" type="password" ${edit ? '' : 'required minlength="8"'} autocomplete="new-password"></div>`}</div><div class="modal-actions"><button type="button" class="secondary" data-action="close-modal">Cancel</button><button class="primary">${edit ? 'Save user' : 'Create user'}</button></div></form>`;
}

function csvEscape(v) { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
function downloadCsv(rows) {
  const cols = ['reference', 'subject', 'date', 'folder', 'from', 'pageCount', 'department', 'subDepartment', 'location', 'username', 'section', 'status'];
  const csv = [cols.join(','), ...rows.map(r => cols.map(c => csvEscape(r[c])).join(','))].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'manga-archive.csv'; a.click(); URL.revokeObjectURL(a.href);
}
async function runFilters() {
  state.filters = {
    search: document.querySelector('#record-search')?.value.trim() || '',
    department: document.querySelector('#filter-department')?.value || '',
    location: document.querySelector('#filter-location')?.value || '',
    folder: document.querySelector('#filter-folder')?.value || '',
    from: document.querySelector('#filter-from')?.value || '',
    status: document.querySelector('#filter-status')?.value || '',
    dateFrom: document.querySelector('#filter-date-from')?.value || '',
    dateTo: document.querySelector('#filter-date-to')?.value || ''
  };
  state.currentPage = 1;
  await render();
}

async function action(name, el) {
  const id = Number(el?.dataset.id);
  switch (name) {
    case 'new-record': showModal('Add archive record', recordForm()); break;
    case 'edit-record': {
      const r = state.records.find(x => x.id === id);
      if (r) showModal('Edit archive record', recordForm(r));
      else { const r2 = (await request('/api/records?perPage=100')).records.find(x => x.id === id); if (r2) showModal('Edit archive record', recordForm(r2)); }
      break;
    }
    case 'delete-record': if (confirm('Delete this archive record?')) { await request(`/api/records/${id}`, { method: 'DELETE', body: '{}' }); toast('Archive record deleted.'); await render(); } break;
    case 'new-user': showModal('Add archive user', userForm()); break;
    case 'edit-user': { const u = state.users.find(x => x.id === id); if (u) showModal('Edit archive user', userForm(u)); break; }
    case 'user-rights': { if (el?.dataset.username) await openUserRightsModal(el.dataset.username, el.dataset.role); break; }
    case 'my-history': await openMySignInHistory(); break;
    case 'delete-user': if (confirm('Delete this user account?')) { await request(`/api/users/${id}`, { method: 'DELETE', body: '{}' }); toast('User account deleted.'); await render(); } break;
    case 'import-csv': showModal('Import archive records', `<div class="callout">CSV must include a header row. Recognized columns include subject, date, folder, from, pageCount, department, subDepartment, location, username, reference and status.</div><form id="import-form"><div class="field"><label>CSV content</label><textarea name="csv" rows="13" required placeholder="subject,date,folder,from,pageCount,department,location\nExample title,2026-01-15,Folder 1,Records Office,12,IT,Head Office"></textarea></div><div class="modal-actions"><button type="button" class="secondary" data-action="close-modal">Cancel</button><button class="primary">Import rows</button></div></form>`); break;
    case 'export-csv': { const rows = (await request('/api/records?perPage=100')).records; downloadCsv(rows); toast('CSV export downloaded.'); break; }
    case 'apply-filters': await runFilters(); break;
    case 'clear-filters': state.filters = {}; state.currentPage = 1; await render(); break;
    case 'refresh': await render(); break;
    case 'cron-refresh': {
      if (el) el.disabled = true;
      toast('Refreshing materialized views & cache…');
      try {
        state.cronStatus = await request('/api/cron-refresh', { method: 'POST', body: JSON.stringify({ refreshMviews: true }) });
        state.cronStatusAt = Date.now();
        state.summaryFetched = 0; state.partsAt = 0;
        state.pendingUsersFetched = 0; state.pendingFilesFetched = 0; state.archiveBreakdownFetched = 0;
        toast('Materialized views refreshed.');
        await render();
      } finally {
        if (el) el.disabled = false;
      }
      break;
    }
    case 'page-prev': if (state.currentPage > 1) await changePage(-1); break;
    case 'page-next': if (state.currentPage * state.perPage < (state.recordTotal || 0)) await changePage(1); break;
    case 'close-modal': document.querySelector('.modal-backdrop')?.remove(); break;
    case 'account':
      showModal('Account settings', `<div class="callout">Signed in as <b>${esc(state.user.username)}</b>. User role: ${esc(state.user.role)}.${state.authMode === 'oracle-ldap' ? ' Your password is verified by DATACENT.AUTHENTICATE_LDAP_AD and is not stored in this app.' : ''}</div>${state.authMode === 'oracle-ldap' ? '' : `<form id="password-form"><div class="form-grid"><div class="field wide"><label>Current password</label><input type="password" name="currentPassword" required></div><div class="field wide"><label>New password (at least 8 characters)</label><input type="password" name="newPassword" required minlength="8"></div></div><div class="modal-actions"><button type="button" class="secondary" data-action="close-modal">Cancel</button><button class="primary">Change password</button></div></form>`}<div class="modal-actions"><button class="secondary" data-action="my-history">My sign-in history</button><button class="secondary" data-action="logout">Sign out</button></div>`);
      break;
    case 'logout': {
      document.querySelectorAll('.modal-backdrop').forEach(m => m.remove());
      const oldUser = state.user;
      await request('/api/logout', { method: 'POST', body: '{}' });
      try { if (oldUser) sessionStorage.setItem('manga-last-user', oldUser.username); } catch {}
      state.csrf = null; state.authMode = 'local'; resetUserView(null); login(); break;
    }
  }
}

function wirePage() {
  wireShell(); wireWorkflow(); wireBot(); wireMovementActions(); wireDonut(); wireDetailPages(); wireLoginLogs();
  const once = (el, fn) => { if (!el || el.dataset.wired) return; el.dataset.wired = '1'; fn(el); };
  document.querySelectorAll('[data-page]').forEach(el => once(el, node => {
    const go = async e => {
      e.preventDefault();
      state.page = node.dataset.page;
      state.detailScope = node.dataset.scope === 'mine' ? 'mine' : 'all';
      state.filters = node.dataset.scope === 'mine' && node.dataset.page === 'records' && state.user ? { username: state.user.username } : {};
      state.currentPage = 1;
      document.querySelector('#sidebar')?.classList.remove('open');
      await render();
    };
    node.addEventListener('click', go);
    if (node.getAttribute('role') === 'button') {
      node.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') go(e); });
    }
  }));
  once(document.querySelector('#account-menu'), el => el.addEventListener('click', () => action('account')));
  document.querySelectorAll('[data-action]').forEach(el => once(el, node => node.addEventListener('click', async e => { e.preventDefault(); try { await action(node.dataset.action, node); } catch (err) { toast(err.message, true); } })));
  once(document.querySelector('#record-per-page'), el => el.addEventListener('change', async e => { state.perPage = Number(e.target.value) || 25; state.currentPage = 1; await render(); }));
  once(document.querySelector('#record-search'), el => el.addEventListener('keydown', async e => { if (e.key === 'Enter') { e.preventDefault(); await runFilters(); } }));
  once(document.querySelector('#movement-form'), el => el.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.currentTarget, id = form.dataset.id, data = Object.fromEntries(new FormData(form));
    try {
      await request(id ? '/api/movements/' + id : '/api/movements', { method: id ? 'PUT' : 'POST', body: JSON.stringify(data) });
      state.movementEditId = null; toast(id ? 'File movement updated.' : 'File movement saved.'); await render();
    } catch (err) { toast(err.message, true); }
  }));
}

function wireDetailPages() {
  const repaintMain = async () => { const m = document.querySelector('#main'); if (m) await paintPage(m); };
  document.querySelector('#pp-search')?.addEventListener('input', e => { state.pendingPagesSearch = e.target.value; repaintMain().then(() => { const el = document.querySelector('#pp-search'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }); });
  document.querySelector('#pp-dept')?.addEventListener('change', e => { state.pendingPagesDept = e.target.value; repaintMain(); });
  document.querySelector('#refresh-pending-pages')?.addEventListener('click', async () => { await loadPendingUsers(true); await repaintMain(); toast('Pending pages updated.'); });
  document.querySelectorAll('[data-drill-user]').forEach(tr => tr.addEventListener('click', async () => {
    state.pendingFilesUser = tr.dataset.drillUser;
    state.pendingFilesFilter = 'all';
    state.page = 'pending-files';
    await render();
  }));

  document.querySelector('#pf-search')?.addEventListener('input', e => { state.pendingFilesSearch = e.target.value; repaintMain().then(() => { const el = document.querySelector('#pf-search'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }); });
  document.querySelector('#pf-dept')?.addEventListener('change', e => { state.pendingFilesDept = e.target.value; repaintMain(); });
  document.querySelectorAll('[data-pf-mode]').forEach(btn => btn.addEventListener('click', () => { state.pendingFilesFilter = btn.dataset.pfMode; repaintMain(); }));
  document.querySelector('#clear-pf-user')?.addEventListener('click', () => { state.pendingFilesUser = ''; repaintMain(); });
  document.querySelector('#refresh-pending-files')?.addEventListener('click', async () => { await loadPendingFiles(true); await repaintMain(); toast('Pending files updated.'); });

  document.querySelector('#ab-search')?.addEventListener('input', e => { state.archiveSearch = e.target.value; repaintMain().then(() => { const el = document.querySelector('#ab-search'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }); });
  document.querySelectorAll('[data-ab-tab]').forEach(btn => btn.addEventListener('click', () => { state.archiveTab = btn.dataset.abTab; repaintMain(); }));
  document.querySelector('#refresh-archived-pages')?.addEventListener('click', async () => { await loadArchiveBreakdown(true); await repaintMain(); toast('Archive breakdown updated.'); });

  document.querySelectorAll('[data-open-dept],[data-open-folder],[data-open-user]').forEach(tr => tr.addEventListener('click', async () => {
    const filters = {};
    if (detailScope() === 'mine' && state.user?.username) filters.username = state.user.username;
    if (tr.dataset.openDept && tr.dataset.openDept !== 'N/A') filters.department = tr.dataset.openDept;
    if (tr.dataset.openFolder && tr.dataset.openFolder !== 'Unassigned Folder') filters.folder = tr.dataset.openFolder;
    if (tr.dataset.openUser && tr.dataset.openUser !== 'Unassigned') filters.username = tr.dataset.openUser;
    state.page = 'records';
    state.filters = filters;
    state.currentPage = 1;
    await render();
  }));
}

function wireMovementActions() {
  document.querySelectorAll('[data-action="movement-update-list"]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); document.querySelector('#movement-history')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  document.querySelectorAll('[data-action="edit-movement"]').forEach(el => el.addEventListener('click', async e => { e.preventDefault(); state.movementEditId = Number(el.dataset.id); await render(); document.querySelector('#movement-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
  document.querySelectorAll('[data-action="cancel-movement"]').forEach(el => el.addEventListener('click', async e => { e.preventDefault(); state.movementEditId = null; await render(); }));
  document.querySelectorAll('[data-action="delete-movement"]').forEach(el => el.addEventListener('click', async e => { e.preventDefault(); if (!confirm('Delete this file movement?')) return; try { await request('/api/movements/' + el.dataset.id, { method: 'DELETE', body: '{}' }); toast('File movement deleted.'); await render(); } catch (err) { toast(err.message, true); } }));
}

function deptOptions() {
  const list = [...((state.summary && state.summary.departments) || [])];
  const sel = state.filters.department;
  if (sel && !list.includes(sel)) list.unshift(sel);
  return list.map(d => `<option ${sel === d ? 'selected' : ''}>${esc(d)}</option>`).join('');
}
async function openDeptRecords(name) {
  if (!name) return;
  state.page = 'records'; state.filters = { department: name }; state.currentPage = 1;
  document.querySelector('#sidebar')?.classList.remove('open');
  await render();
}
function wireDonut() {
  document.querySelectorAll('.legend-link').forEach(el => {
    el.addEventListener('click', () => openDeptRecords(el.dataset.dept));
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDeptRecords(el.dataset.dept); } });
  });
  document.querySelectorAll('.donut-box').forEach(box => {
    let segs = [];
    try { segs = JSON.parse(box.dataset.segments || '[]'); } catch {}
    const ring = box.querySelector('.donut');
    const pick = e => {
      const r = ring.getBoundingClientRect(), R = r.width / 2, dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R), dist = Math.hypot(dx, dy);
      if (!segs.length || dist > R || dist < R * 0.52) return null;
      let a = Math.atan2(dx, -dy) * 180 / Math.PI;
      if (a < 0) a += 360;
      return segs.find(x => a >= x[1] && a < x[2]) || segs[segs.length - 1];
    };
    box.addEventListener('mousemove', e => { const x = pick(e); box.style.cursor = x ? 'pointer' : 'default'; box.title = x ? `${x[0]} · ${fmt(x[3])} pages. Click to open its records` : ''; });
    box.addEventListener('click', e => { const x = pick(e); if (x) openDeptRecords(x[0]); });
  });
}

function wireShell() {
  const once = (el, fn) => { if (!el || el.dataset.wired) return; el.dataset.wired = '1'; fn(el); };
  once(document.querySelector('#quick-search'), el => el.addEventListener('submit', e => { e.preventDefault(); const q = document.querySelector('#quick-search-input').value.trim(); if (!q) return; state.page = 'records'; state.filters = { search: q }; state.currentPage = 1; render(); }));
  once(document.querySelector('#toggle-nav'), el => el.addEventListener('click', () => document.querySelector('#sidebar')?.classList.toggle('open')));
  once(document.querySelector('#collapse-nav'), el => el.addEventListener('click', () => { state.collapsed = !state.collapsed; document.querySelector('#shell')?.classList.toggle('collapsed', state.collapsed); try { localStorage.setItem('manga-collapsed', state.collapsed ? '1' : '0'); } catch {} }));
  once(document.querySelector('#theme-toggle'), el => el.addEventListener('click', () => { const next = document.documentElement.dataset.theme === 'teal' ? 'navy' : 'teal'; document.documentElement.dataset.theme = next; try { localStorage.setItem('manga-theme', next); } catch {} toast(next === 'teal' ? 'Executive Teal theme' : 'Blue Navy theme'); }));
  once(document.querySelector('#start-tour-btn'), el => el.addEventListener('click', () => startGuidedTour()));
  document.querySelectorAll('[data-table-filter]').forEach(input => once(input, el => el.addEventListener('input', () => {
    const q = el.value.trim().toLowerCase();
    const panelEl = el.closest('.panel');
    panelEl?.querySelectorAll('tbody tr').forEach(tr => { tr.hidden = !!q && !tr.textContent.toLowerCase().includes(q); });
  })));
}

// ---------- Workflow Designer ----------
const WF_BASE = [
  { id: 'start', t: 'start', x: 16, y: 110, title: 'File Received', role: 'Records Section', sla: 1, d: 'M5 3l14 9-14 9z', desc: 'The physical file arrives from the department with its reference number.' },
  { id: 'scan', t: 'task', x: 224, y: 110, title: 'Scanning', role: 'Scanning Team', sla: 4, d: 'M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M4 12h16', desc: 'Pages are scanned and the page count is captured for the Progress Report.' },
  { id: 'qc', t: 'dec', x: 432, y: 110, title: 'Quality Check', role: 'QC Officer', sla: 2, d: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4', desc: 'Decision: scan quality is checked. A failed scan goes back to Scanning.' },
  { id: 'idx', t: 'task', x: 640, y: 110, title: 'Indexing & Metadata', role: 'Records Section', sla: 3, d: 'M4 6h16M4 12h10M4 18h7', desc: 'Subject, date, folder, sender and department are entered for the record.' },
  { id: 'appr', t: 'dec', x: 848, y: 110, title: 'Dept Approval', role: 'Department Head', sla: 8, d: 'M9 12l2 2 4-4M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', desc: 'Decision: the department head approves the record or sends it back for correction.' },
  { id: 'arch', t: 'task', x: 848, y: 270, title: 'Archive to Oracle', role: 'Archive Admin', sla: 1, d: 'M3 7h18v4H3zM5 11v8h14v-8M10 15h4', desc: 'The approved record is stored in the archive database and becomes searchable.' },
  { id: 'hand', t: 'task', x: 640, y: 270, title: 'File Handover', role: 'Records Section', sla: 2, d: 'M7 7h13l-3-3M17 17H4l3 3', desc: 'The physical file is booked out through File In And Out and handed over.' },
  { id: 'end', t: 'end', x: 432, y: 270, title: 'Completed', role: 'Archive Admin', sla: 0, d: 'M5 12l5 5 9-10', desc: 'The workflow instance is closed and appears in the day, week and month reports.' }
];
const WF_EDGES = [['start', 'scan', 'R', 'L', '', 'n'], ['scan', 'qc', 'R', 'L', '', 'n'], ['qc', 'idx', 'R', 'L', 'Pass', 'n'], ['idx', 'appr', 'R', 'L', '', 'n'], ['appr', 'arch', 'B', 'T', 'Approved', 'v'], ['arch', 'hand', 'L', 'R', '', 'n'], ['hand', 'end', 'L', 'R', '', 'n'], ['qc', 'scan', 'B', 'B', 'Fail: rescan', 'dn'], ['appr', 'idx', 'T', 'T', 'Reject: fix metadata', 'up']];
const WF_ROLES = ['Records Section', 'Scanning Team', 'QC Officer', 'Department Head', 'Archive Admin'];
function wfState() { if (!state.wf) { let saved = {}; try { saved = JSON.parse(localStorage.getItem('manga-workflow-v1') || '{}'); } catch {} state.wf = { sel: 'scan', ne: saved.ne || {}, pub: !!saved.pub, msg: '' }; } return state.wf; }
function wfSave() { const w = wfState(); try { localStorage.setItem('manga-workflow-v1', JSON.stringify({ ne: w.ne, pub: w.pub })); } catch {} }
function wfNodes() { const w = wfState(); return WF_BASE.map(n => ({ notify: n.t === 'task' || n.t === 'dec', ...n, ...(w.ne[n.id] || {}) })); }
function wfEdit(patch) { const w = wfState(); w.ne[w.sel] = { ...(w.ne[w.sel] || {}), ...patch }; w.pub = false; wfSave(); }
function workflowPage() {
  const w = wfState(), nodes = wfNodes(), by = {}; nodes.forEach(n => by[n.id] = n); const sel = by[w.sel] || nodes[0];
  const W = 168, H = 68, anc = (n, a) => a === 'R' ? [n.x + W, n.y + H / 2] : a === 'L' ? [n.x, n.y + H / 2] : a === 'T' ? [n.x + W / 2, n.y] : [n.x + W / 2, n.y + H];
  const sum = { steps: nodes.length, dec: nodes.filter(n => n.t === 'dec').length, sla: nodes.reduce((a, n) => a + (Number(n.sla) || 0), 0), loops: WF_EDGES.filter(e => e[5] === 'dn' || e[5] === 'up').length };
  const edges = WF_EDGES.map(e => {
    const p1 = anc(by[e[0]], e[2]), p2 = anc(by[e[1]], e[3]), bad = e[5] === 'dn' || e[5] === 'up';
    let d = `M${p1[0]} ${p1[1]} L${p2[0]} ${p2[1]}`, lx = (p1[0] + p2[0]) / 2, ly = (p1[1] + p2[1]) / 2 - 8, an = 'middle';
    if (e[5] === 'v') { lx = p1[0] + 10; ly = (p1[1] + p2[1]) / 2 + 4; an = 'start'; }
    if (e[5] === 'dn') { d = `M${p1[0]} ${p1[1]} C${p1[0]} ${p1[1] + 80} ${p2[0]} ${p2[1] + 80} ${p2[0]} ${p2[1]}`; lx = (p1[0] + p2[0]) / 2; ly = p1[1] + 80; }
    if (e[5] === 'up') { d = `M${p1[0]} ${p1[1]} C${p1[0]} ${p1[1] - 80} ${p2[0]} ${p2[1] - 80} ${p2[0]} ${p2[1]}`; lx = (p1[0] + p2[0]) / 2; ly = p1[1] - 70; }
    const c = bad ? '#be123c' : '#475569';
    return `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.5" stroke-dasharray="${bad ? '6 5' : '0'}" marker-end="url(#${bad ? 'wfr' : 'wfa'})"/><text x="${lx}" y="${ly}" text-anchor="${an}" font-size="12" font-weight="700" fill="${c}">${esc(e[4])}</text>`;
  }).join('');
  const nodeHtml = nodes.map(n => `<button type="button" class="wn ${n.t}${n.id === sel.id ? ' sel' : ''}" data-node="${n.id}" style="left:${n.x}px;top:${n.y}px" aria-pressed="${n.id === sel.id}"><span class="wi"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${n.d}"/></svg></span><span><b>${esc(n.title)}</b><small>${esc(n.role)}${n.sla ? ` · ${n.sla}h` : ''}</small></span></button>`).join('');
  const typ = { start: 'Start', task: 'Task', dec: 'Decision', end: 'End' };
  const rows = nodes.map(n => `<tr><td>${esc(n.title)}</td><td>${typ[n.t]}</td><td>${esc(n.role)}</td><td class="num">${n.sla} h</td><td>${n.notify ? 'Email' : '—'}</td></tr>`).join('');
  return `${head('Workflow Designer', 'Design how a document moves from scan to archive. Click a step to edit it.')}<div class="banner-note"><b>Designer mode</b> · Your changes are saved in this browser. Use <b>Export JSON</b> to share the workflow.</div><div class="stat-grid">${stat('Total steps', sum.steps, 'On the canvas', '▤', '#eaf3ff')}${stat('Decision points', sum.dec, 'Pass / fail branches', '⌖', '#fff3df')}${stat('End-to-end SLA', sum.sla + ' h', 'Sum of all step SLAs', '◷', '#e5f6f0')}${stat('Rework loops', sum.loops, 'Return paths', '▧', '#f8eafa')}</div><section class="panel"><div class="panel-head"><div><h2>Document archiving workflow</h2><p>Version 1.3 · <span class="badge ${w.pub ? '' : 'pending'}">${w.pub ? 'Published' : 'Draft'}</span></p></div><div class="head-actions"><button class="secondary small" data-wf="validate">Validate</button><button class="secondary small" data-wf="export">Export JSON</button><button class="secondary small" data-wf="reset">Reset</button><button class="secondary small" data-wf="draft">Save draft</button><button class="primary small" data-wf="publish">Publish</button></div></div><div class="panel-body"><p class="wf-msg" id="wf-msg" role="status">${esc(w.msg)}</p><div class="wf-scroll"><div class="cv"><svg width="1040" height="400" viewBox="0 0 1040 400" aria-hidden="true"><defs><marker id="wfa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10z" fill="#475569"/></marker><marker id="wfr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10z" fill="#be123c"/></marker></defs>${edges}</svg>${nodeHtml}</div></div><div class="legd"><span><i style="background:var(--p2)"></i>Start / task</span><span><i style="background:#fde68a;border:1px solid #f59e0b"></i>Decision</span><span><i style="background:#047857"></i>Completed</span><span><i style="background:#be123c"></i>Rejected path (returns to an earlier step)</span></div></div></section><div class="grid-eq"><section class="panel"><div class="panel-head"><div><h2>Step properties</h2><p>${esc(typ[sel.t])} step</p></div></div><div class="pp"><p class="desc">${esc(sel.desc)}</p><label for="wf-title">Step name</label><input id="wf-title" type="text" value="${esc(sel.title)}" maxlength="40"><label for="wf-role">Assigned role</label><select id="wf-role">${WF_ROLES.map(r => `<option${r === sel.role ? ' selected' : ''}>${r}</option>`).join('')}</select><label>SLA (hours)</label><div class="stp"><button type="button" data-wf="sla-" aria-label="Decrease SLA">−</button><output>${sel.sla} h</output><button type="button" data-wf="sla+" aria-label="Increase SLA">+</button></div><label class="chk"><input type="checkbox" id="wf-notify"${sel.notify ? ' checked' : ''}>Notify assignee by email</label></div></section><section class="panel"><div class="panel-head"><div><h2>Workflow steps</h2><p>Role, SLA and notification per step</p></div></div><div class="table-wrap"><table><thead><tr><th>Step</th><th>Type</th><th>Role</th><th class="num">SLA</th><th>Notify</th></tr></thead><tbody>${rows}</tbody></table></div></section></div>`;
}
function repaintWorkflow() { const main = document.querySelector('#main'); if (!main || state.page !== 'workflow') return; main.innerHTML = workflowPage(); wireWorkflow(); }
function wfMsg(t) { const w = wfState(); w.msg = t; const el = document.querySelector('#wf-msg'); if (el) el.textContent = t; }
function wireWorkflow() {
  if (state.page !== 'workflow') return;
  const w = wfState();
  document.querySelectorAll('[data-node]').forEach(b => b.addEventListener('click', () => { w.sel = b.dataset.node; repaintWorkflow(); }));
  document.querySelector('#wf-title')?.addEventListener('input', e => { const v = e.target.value || 'Untitled step'; wfEdit({ title: v }); const b = document.querySelector(`[data-node="${w.sel}"] b`); if (b) b.textContent = v; });
  document.querySelector('#wf-role')?.addEventListener('change', e => { wfEdit({ role: e.target.value }); repaintWorkflow(); });
  document.querySelector('#wf-notify')?.addEventListener('change', e => { wfEdit({ notify: e.target.checked }); repaintWorkflow(); });
  document.querySelectorAll('[data-wf]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.wf, cur = wfNodes().find(n => n.id === w.sel);
    if (k === 'sla+' || k === 'sla-') { wfEdit({ sla: Math.max(0, (Number(cur.sla) || 0) + (k === 'sla+' ? 1 : -1)) }); repaintWorkflow(); return; }
    if (k === 'validate') { const nodes = wfNodes(), bad = nodes.filter(n => n.t === 'task' && !(Number(n.sla) > 0)); wfMsg(bad.length ? `Check: "${bad[0].title}" has no SLA hours.` : `Validation passed: ${nodes.length} steps, ${nodes.filter(n => n.t === 'dec').length} decision points.`); return; }
    if (k === 'draft') { w.pub = false; wfSave(); w.msg = 'Draft saved in this browser.'; repaintWorkflow(); return; }
    if (k === 'publish') { w.pub = true; wfSave(); w.msg = 'Workflow v1.3 marked as published (stored in this browser).'; repaintWorkflow(); return; }
    if (k === 'reset') { if (!confirm('Reset the workflow to its default steps?')) return; w.ne = {}; w.pub = false; w.msg = 'Workflow reset to defaults.'; wfSave(); repaintWorkflow(); return; }
    if (k === 'export') { const data = { name: 'Document archiving workflow', version: '1.3', nodes: wfNodes().map(({ id, t, title, role, sla, notify }) => ({ id, type: t, title, role, slaHours: sla, notify })), edges: WF_EDGES.map(e => ({ from: e[0], to: e[1], label: e[4] || undefined })) }; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = 'manga-workflow.json'; a.click(); URL.revokeObjectURL(a.href); toast('Workflow exported.'); }
  }));
}

// ---------- AI Assistant + Animated Guided Application Tour ----------
const TOUR_STEPS = [
  { page: 'reports', target: '#reports-stat-grid', title: 'Progress Report KPI Cards', text: 'After signing in, Progress Report opens first. Click any of the 4 KPI cards—Total Archived Pages, Pending Pages, Archived Files, or Pending Files—to drill down into full details.' },
  { page: 'reports', target: '#card-pending-pages', title: 'Pending Pages Drill-Down', text: 'Click this card to see which user and department have pending pages, when each item was assigned, and how many days it has been pending.' },
  { page: 'reports', target: '#card-pending-files', title: 'Pending Files & Folder Breakdown', text: 'Click this card to view pending files grouped by folder name, along with document department, assigned user, assigned date, and pending duration.' },
  { page: 'reports', target: '#card-archived-pages', title: 'Total Archived Pages Breakdown', text: 'Click Total Archived Pages to explore department-wise, folder-wise, and user-wise archived page totals.' },
  { page: 'reports', target: '#cron-pill', title: 'Materialized Views & 5-Min Cron', text: 'Oracle Materialized Views and the 5-minute background cron job keep all data loading fast (under 5 seconds). Admins can click "Refresh Now" anytime.' },
  { page: 'home', target: '.main', title: 'Executive Dashboard', text: 'View the daily archive trend line chart, top departments bar chart, and the latest archived files with username, department, and page count.' },
  { page: 'records', target: '.filter-card', title: 'Manga_All_Record & Fast Filters', text: 'Filter and search all archive records instantly by department, location, folder, sender, or keyword.' },
  { page: 'search', target: '.filter-grid', title: 'Extended Search', text: 'Search across the entire archive by date range, department, location, or keyword and open direct Oracle document links.' },
  { page: 'movements', target: '#movement-form', title: 'File In And Out Tracking', text: 'Record and update physical file Time-In, Time-Out, handover, and remarks directly in DATACENT.FILE_TRACKING.' },
  { page: 'department', target: '.main', title: 'Department Wise Record', text: 'Review your own scanned pages, archived documents, and under-progress items—click any card to view records scoped to your account.' },
  { page: 'workflow', target: '.wf-scroll', title: 'Interactive Workflow Designer', text: 'Visualize and customize every step, assigned role, and SLA from scanning to Oracle archiving on an interactive canvas.' },
  { page: 'reports', target: '#quick-search', title: 'Quick Search, Theme & App Tour', text: 'Use the top bar to quick-search records, toggle Navy/Teal themes, or relaunch this guided tour anytime.' },
  { page: 'reports', target: '#bot-toggle', title: 'AI Archive Assistant', text: 'I am your Archive AI Assistant! Ask me about pending pages, pending files, top departments, top scanners, or type "tour" to replay this guided walkthrough.' }
];

function clearTourHighlight() {
  document.querySelectorAll('.tour-highlight').forEach(el => el.classList.remove('tour-highlight'));
}

async function startGuidedTour(startIdx = 0) {
  const allowedSteps = TOUR_STEPS.filter(s => navAllowed(s.page));
  if (!allowedSteps.length) return;
  const c = chatState();
  c.open = false;
  paintBot();
  state.tour = { active: true, steps: allowedSteps, idx: Math.max(0, Math.min(startIdx, allowedSteps.length - 1)), auto: false, timer: null };
  await showTourStep();
}

function endGuidedTour() {
  if (state.tour?.timer) clearTimeout(state.tour.timer);
  state.tour = null;
  clearTourHighlight();
  document.querySelector('#tour-overlay')?.remove();
}

async function showTourStep() {
  const t = state.tour;
  if (!t || !t.active) return;
  if (t.timer) { clearTimeout(t.timer); t.timer = null; }
  const step = t.steps[t.idx];
  if (state.page !== step.page) {
    state.page = step.page;
    state.filters = {};
    state.currentPage = 1;
    await render();
  }
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 120)));
  if (!state.tour || !state.tour.active) return;

  clearTourHighlight();
  const targetEl = document.querySelector(step.target) || document.querySelector('#main') || document.body;
  targetEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
  await new Promise(r => setTimeout(r, 260));
  if (!state.tour || !state.tour.active) return;

  targetEl.classList.add('tour-highlight');
  const rect = targetEl.getBoundingClientRect();

  let overlay = document.querySelector('#tour-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'tour-overlay';
    overlay.className = 'tour-overlay';
    document.body.appendChild(overlay);
  }

  const pad = 8;
  const sLeft = Math.max(4, rect.left - pad);
  const sTop = Math.max(4, rect.top - pad);
  const sWidth = Math.min(window.innerWidth - 8, rect.width + pad * 2);
  const sHeight = Math.min(window.innerHeight - 8, rect.height + pad * 2);

  // Position floating card cleanly below or above spotlight
  const cardW = Math.min(390, window.innerWidth - 24);
  const spaceBelow = window.innerHeight - (sTop + sHeight);
  const placeBelow = spaceBelow > 235 || sTop < 220;
  const cardTop = placeBelow ? Math.min(window.innerHeight - 235, sTop + sHeight + 18) : Math.max(12, sTop - 235);
  const cardLeft = Math.max(12, Math.min(window.innerWidth - cardW - 12, sLeft + sWidth / 2 - cardW / 2));

  // Position animated pointer arrow directly pointing at target
  const ptrLeft = Math.max(16, Math.min(window.innerWidth - 52, sLeft + Math.min(sWidth * 0.5, 160)));
  const ptrTop = placeBelow ? (sTop + sHeight - 4) : (sTop - 36);
  const ptrDir = placeBelow ? 'up' : 'down';

  const pct = Math.round(((t.idx + 1) / t.steps.length) * 100);
  overlay.innerHTML = `
    <div class="tour-spotlight" style="left:${sLeft}px;top:${sTop}px;width:${sWidth}px;height:${sHeight}px"></div>
    <div class="tour-pointer ${ptrDir}" style="left:${ptrLeft}px;top:${ptrTop}px" aria-hidden="true">
      <svg width="38" height="38" viewBox="0 0 24 24" fill="#22d3ee" stroke="#0b1f3a" stroke-width="1.6"><path d="M12 2l6 8h-4v10h-4V10H6z"/></svg>
    </div>
    <div class="tour-card" style="left:${cardLeft}px;top:${cardTop}px;width:${cardW}px" role="dialog" aria-label="Application Guided Tour">
      <div class="tour-head">
        <span class="tour-badge">AI Guide · Step ${t.idx + 1} of ${t.steps.length}</span>
        <button type="button" class="tour-close" id="tour-end" aria-label="Close tour">✕</button>
      </div>
      <div class="tour-progress"><i style="width:${pct}%"></i></div>
      <h3>${esc(step.title)}</h3>
      <p>${esc(step.text)}</p>
      <div class="tour-actions">
        <button type="button" class="secondary small" id="tour-prev" ${t.idx === 0 ? 'disabled' : ''}>← Back</button>
        <button type="button" class="secondary small" id="tour-auto">${t.auto ? '⏸ Pause' : '▶ Auto'}</button>
        <button type="button" class="primary small" id="tour-next">${t.idx === t.steps.length - 1 ? 'Finish ✓' : 'Next →'}</button>
      </div>
    </div>
  `;

  overlay.querySelector('#tour-end').addEventListener('click', endGuidedTour);
  overlay.querySelector('#tour-prev').addEventListener('click', () => { if (t.idx > 0) { t.idx--; showTourStep(); } });
  overlay.querySelector('#tour-next').addEventListener('click', () => { if (t.idx < t.steps.length - 1) { t.idx++; showTourStep(); } else { endGuidedTour(); toast('Guided Tour completed!'); } });
  overlay.querySelector('#tour-auto').addEventListener('click', () => {
    t.auto = !t.auto;
    showTourStep();
  });

  if (t.auto) {
    t.timer = setTimeout(() => {
      if (!state.tour || !state.tour.active) return;
      if (t.idx < t.steps.length - 1) { t.idx++; showTourStep(); }
      else { endGuidedTour(); toast('Guided Tour completed!'); }
    }, 4500);
  }
}

document.addEventListener('keydown', e => {
  if (!state.tour || !state.tour.active) return;
  if (e.key === 'Escape') endGuidedTour();
  if (e.key === 'ArrowRight') { if (state.tour.idx < state.tour.steps.length - 1) { state.tour.idx++; showTourStep(); } else endGuidedTour(); }
  if (e.key === 'ArrowLeft' && state.tour.idx > 0) { state.tour.idx--; showTourStep(); }
});

function chatState() {
  return state.chat || (state.chat = {
    open: false,
    busy: false,
    msgs: [{ b: 1, t: 'Hello! I am the Manga Archive AI Assistant. Ask me about pending pages, pending files, archived pages, top departments, workflow summary, or click "Guided Tour" for an interactive walkthrough of the app.' }]
  });
}
const BOT_CHIPS = ['✨ Guided Tour', 'Pending pages', 'Pending files', 'Top departments', 'Archived pages'];

function botHtml() {
  if (state.user?.rights?.ai === 'none') return '';
  const c = chatState();
  const chat = c.open ? `<section class="chat" aria-label="Archive AI assistant"><div class="chh"><div><b>Archive AI Assistant</b><span>Smart insights &amp; animated app tour</span></div><div class="chh-btns"><button class="tour-mini-btn" id="chat-tour-btn" type="button" title="Start animated tour">▶ Tour</button><button class="chx" id="chat-close" type="button" aria-label="Close chat">${ic('x')}</button></div></div><div class="msgs" id="chat-msgs" aria-live="polite">${c.msgs.map(m => `<div class="m ${m.b ? 'b' : 'u'}">${esc(m.t).replace(/\n/g, '<br>')}</div>`).join('')}</div><div class="chips">${BOT_CHIPS.map(t => `<button class="chip" type="button" data-chip="${esc(t)}">${esc(t)}</button>`).join('')}</div><form class="inp" id="chat-form"><input id="chat-input" type="text" placeholder="Ask a question or type 'tour'…" aria-label="Message" autocomplete="off"><button class="send" type="submit" aria-label="Send">${ic('send')}</button></form></section>` : '';
  return `${chat}<button class="bot" id="bot-toggle" type="button" aria-label="${c.open ? 'Close' : 'Open'} AI assistant"><span class="ring"></span>${c.open ? '' : '<span class="tip">Hi! Need help or a tour?</span>'}<svg width="84" height="96" viewBox="0 0 84 96" aria-hidden="true"><defs><linearGradient id="bh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--p2)"/><stop offset="1" style="stop-color:#0e7490"/></linearGradient></defs><line x1="42" y1="14" x2="42" y2="24" stroke="#1e3a8a" stroke-width="3" stroke-linecap="round"/><circle class="ant" cx="42" cy="10" r="5" fill="#f59e0b"/><g class="arm"><rect x="4" y="48" width="9" height="22" rx="4.5" fill="#1e40af"/></g><rect x="71" y="48" width="9" height="22" rx="4.5" fill="#1e40af"/><rect x="12" y="24" width="60" height="50" rx="18" fill="url(#bh)"/><rect x="19" y="32" width="46" height="30" rx="12" fill="#0b1f3a"/><ellipse class="eye" cx="32" cy="46" rx="5" ry="6.5" fill="#67e8f9"/><ellipse class="eye" cx="52" cy="46" rx="5" ry="6.5" fill="#67e8f9"/><path d="M36 57q6 4 12 0" stroke="#67e8f9" stroke-width="2.4" fill="none" stroke-linecap="round"/><rect x="28" y="78" width="28" height="14" rx="7" fill="#1e40af"/></svg></button>`;
}
function paintBot(focus) {
  const root = document.querySelector('#bot-root');
  if (!root) return;
  root.innerHTML = botHtml();
  wireBot(true);
  const box = document.querySelector('#chat-msgs');
  if (box) box.scrollTop = box.scrollHeight;
  if (focus) document.querySelector('#chat-input')?.focus();
}
function wireBot(force) {
  const root = document.querySelector('#bot-root');
  if (!root || (root.dataset.wired && !force)) return;
  root.dataset.wired = '1';
  const c = chatState();
  root.querySelector('#bot-toggle')?.addEventListener('click', () => { c.open = !c.open; paintBot(c.open); });
  root.querySelector('#chat-close')?.addEventListener('click', () => { c.open = false; paintBot(); });
  root.querySelector('#chat-tour-btn')?.addEventListener('click', () => startGuidedTour());
  root.querySelectorAll('[data-chip]').forEach(b => b.addEventListener('click', () => askBot(b.dataset.chip)));
  root.querySelector('#chat-form')?.addEventListener('submit', e => { e.preventDefault(); const i = document.querySelector('#chat-input'); const v = i.value.trim(); if (v) askBot(v); });
}
async function askBot(text) {
  const c = chatState();
  if (c.busy) return;
  if (/tour|guide|walkthrough|sikhao|batao/i.test(text)) {
    c.msgs.push({ b: 0, t: text }, { b: 1, t: 'Starting the animated interactive Guided Tour across the app!' });
    paintBot();
    setTimeout(() => startGuidedTour(), 350);
    return;
  }
  c.busy = true;
  c.msgs.push({ b: 0, t: text }, { b: 1, t: '…' });
  paintBot(true);
  let reply;
  try { reply = await assistantReply(text); }
  catch (err) { reply = { t: 'Sorry, I could not read the archive data right now. ' + (err.message || '') }; }
  c.msgs[c.msgs.length - 1] = { b: 1, t: reply.t };
  c.busy = false;
  paintBot(true);
  if (reply.page && navAllowed(reply.page)) {
    state.page = reply.page; state.filters = {}; state.currentPage = 1;
    document.querySelector('#sidebar')?.classList.remove('open');
    await render();
  }
}

async function assistantReply(q) {
  const t = q.toLowerCase();
  const pages = [
    [/pending files/, 'pending-files', 'Pending Files'],
    [/pending pages/, 'pending-pages', 'Pending Pages'],
    [/archived pages|archive breakdown/, 'archived-pages', 'Total Archived Pages'],
    [/progress|report/, 'reports', 'Progress Report'],
    [/workflow/, 'workflow', 'Workflow Designer'],
    [/extended|search/, 'search', 'Extended Search'],
    [/file in|movement|file out/, 'movements', 'File In And Out'],
    [/user manage|users page/, 'users', 'User Management'],
    [/department wise|department page/, 'department', 'Department Wise Record'],
    [/record/, 'records', 'Manga_All_Record'],
    [/dashboard|home/, 'home', 'Dashboard']
  ];
  if (/\b(open|go to|take me|show me the|kholo|dikhao)\b/.test(t)) {
    const hit = pages.find(p => p[0].test(t));
    if (hit) {
      if (!navAllowed(hit[1])) return { t: `${hit[2]} is available to Admin users only.` };
      return { t: `Opening ${hit[2]}…`, page: hit[1] };
    }
  }
  const needSummary = /pending|archived|total|scanned|pages|department|dept|scan|user/.test(t);
  if (needSummary && (!state.summary || state.summary.archivedPages === undefined)) { try { await loadSummary(true); } catch {} }
  const s = state.summary || {};
  const top = (o, n = 5) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v], i) => `${i + 1}. ${k} — ${fmt(v)} pages`).join('\n');
  if (/pending file/.test(t)) {
    try { await loadPendingFiles(); } catch {}
    const pf = state.pendingFiles || {};
    return { t: `Pending Files: ${fmt(pf.totalFiles)} files in circulation (${fmt(pf.withPagesCount)} with page counts, ${fmt(pf.totalPages)} pages). Opening Pending Files…`, page: 'pending-files' };
  }
  if (/pending/.test(t)) {
    try { await loadPendingUsers(); } catch {}
    const pu = state.pendingUsers || {};
    return { t: `Pending Pages: ${statCount(s, 'pendingPages', s.pendingPages)} pages across ${fmt(s.pendingFiles)} files (${fmt(pu.totalUsers)} users). Opening Pending Pages details…`, page: 'pending-pages' };
  }
  if (/department|dept/.test(t)) return Object.keys(s.byDept || {}).length ? { t: 'Top departments by archived pages:\n' + top(s.byDept) } : { t: 'Department totals are not available yet.' };
  if (/scanner|scan user|user|who/.test(t) && !/workflow/.test(t)) return Object.keys(s.byUser || {}).length ? { t: 'Top scanning users:\n' + top(s.byUser) } : { t: 'User totals are not available yet.' };
  if (/archived|total|scanned|pages/.test(t)) return s.archivedPages === undefined ? { t: 'Archive totals are not loaded yet.' } : { t: `Archived: ${statCount(s, 'archivedPages', s.archivedPages)} pages in ${fmt(s.archivedFiles)} files. Opening breakdown…`, page: 'archived-pages' };
  if (/workflow|step|sla/.test(t)) { const n = wfNodes(); return { t: `The archiving workflow has ${n.length} steps, ${n.filter(x => x.t === 'dec').length} decision points and a total SLA of ${n.reduce((a, x) => a + (Number(x.sla) || 0), 0)} hours. Say "open workflow" to edit it.` }; }
  const m = t.match(/(?:find|search|dhoond\w*)\s+(.+)/);
  if (m) {
    const kw = m[1].trim();
    const hits = (state.records || []).filter(r => String(r.subject || '').toLowerCase().includes(kw)).slice(0, 3);
    return hits.length ? { t: `Found in the loaded records:\n` + hits.map(r => `• ${r.subject} (${r.department || '—'}, ${fmt(r.pageCount)} pages)`).join('\n') } : { t: `No loaded record matches "${kw}". Say "open extended search" to search the whole archive.` };
  }
  return { t: 'You can ask me about: "Guided Tour", "Pending pages", "Pending files", "Top departments", "Top scanners", "Archived pages", "Workflow summary", or "find <keyword>". You can also say "open dashboard" or "open extended search".' };
}

async function boot() {
  resetUserView(null);
  try {
    const s = await request('/api/session');
    state.user = s.user;
    state.csrf = s.csrf;
    state.authMode = s.authMode || 'local';
    if (state.user) {
      state.page = state.user.role === 'Admin' ? 'reports' : 'records';
      state.dataStatus = null;
      state.live = !!s.oracleEnabled;
      if (state.live) hydrateFromCached(s.cached);
      if (state.live && !state.recordsSnapshot) {
        try {
          const saved = JSON.parse(sessionStorage.getItem(`manga-live-v3:${state.user.role}:${state.user.username}:${encodeURIComponent(state.user.department || '')}:10`) || 'null');
          if (saved && Date.now() - saved.savedAt < 30 * 60 * 1000 && Array.isArray(saved.result?.records)) {
            state.records = saved.result.records;
            state.filtered = state.records;
            state.recordTotal = saved.result.total;
            state.hasMore = !!saved.result.hasMore;
            state.recordsSnapshot = true;
            state.recordsStale = true;
          }
        } catch {}
      }
      await render();
    } else login();
  } catch {
    login();
  }
}
boot();
