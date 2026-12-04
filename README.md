# Manga Archive (Node.js)

**Application URL:** [Manga Archive](https://manga-archive.sngpl.com.pk/) (`https://manga-archive.sngpl.com.pk/`)

## Quick Start (HTTPS & Fast Materialized Views)

1. **Install dependencies (Oracle Node driver):**
   ```bash
   npm install --omit=dev
   ```
2. **Setup Oracle Materialized Views & 5-Minute Cron Job (one-time):**
   ```bash
   node scripts/setup-materialized-views.js
   ```
   *(Creates `MV_MANGA_*` views and `MANGA_MV_REFRESH_JOB` refreshing every 5 minutes in `DATACENT`.)*
3. **Configure HTTPS Domain (`https://manga-archive.sngpl.com.pk/`) (one-time as Administrator):**
   - Double-click **`Setup-Company-Domain.bat`** on the host PC and click **Yes** on the UAC prompt.
   - Generates & trusts the TLS certificate (`certs/manga-archive.pfx`), maps `manga-archive.sngpl.com.pk`, forwards port `443 -> 3443` and `80 -> 3002`, and opens Windows Firewall.
   - **Access from OTHER PCs on the SNGPL network:**
     - **Permanent (recommended for all PCs):** Ask SNGPL IT/DNS to add one internal DNS A-Record: `manga-archive.sngpl.com.pk -> 172.17.133.103` (and keep the host PC on company Ethernet LAN, since corporate Wi-Fi often has client isolation).
     - **Immediate (per client PC before IT adds DNS):** Run **`Setup-Client-PC.bat`** as Administrator on the other PC (it maps `manga-archive.sngpl.com.pk -> 172.17.133.103`, trusts `certs/manga-archive.cer` if copied alongside, and tests TCP 443 connectivity).
4. **Start the Server:**
   - Double-click **`start-windows.bat`** (or `Install-MangaArchive-Background.bat` for background startup).
5. **Open Application:**
   - **Zero-setup SNGPL AD Domain URL (any SNGPL PC):** `http://ho-it-pc133-103.sngpl.com.pk`
   - **Custom Domain (after IT DNS CNAME/A-Record):** `http://manga-archive.sngpl.com.pk` (or `https://manga-archive.sngpl.com.pk` when `HTTPS_ENABLED=true` in `.env`)
   - **Direct IP / Local URL:** `http://172.17.133.103:3002` / `http://localhost:3002`

---

Yeh local Node.js recreation aapki Oracle APEX **Manga Archive** application ke screenshots aur `f183` application export ko dekh kar banayi gayi hai. Is mein sign-in, executive dashboard, archive register, progress reports, pending pages/files drill-downs, file in/out, user management, department-wise records, extended search, workflow designer, AI assistant guided tour aur 5-minute materialized view cron caching shamil hain.

## Shuru karne ka tareeqa

1. Windows par Node.js 20 ya is se naya version aur Oracle Instant Client ka `sqlplus.exe` hona chahiye. Aapke computer par yeh `D:\SOFTWARE\instantclient_21_8` mein mila hai.
2. Live Oracle connection ke liye `.env.example` ki copy bana kar uska naam `.env` rakhein. `ORACLE_ENABLED=true` karein. Toad mein jo Oracle login dikh raha hai us ke mutabiq `ORACLE_USER=DATACENT` aur `ORACLE_CONNECT_STRING=APEXDB` set karein. `ORACLE_PASSWORD` mein DATACENT Oracle database password apne server par darj karein; password chat mein bhejne ki zaroorat nahi. `TNS_ADMIN` ko us folder par set karein jahan `tnsnames.ora` file hai. Agar Oracle ka Direct connection use karte hain to `ORACLE_CONNECT_STRING` mein `host:port/service_name` de sakte hain aur `TNS_ADMIN` chhor dein.
3. Company LDAP login ke liye app existing Oracle function `DATACENT.AUTHENTICATE_LDAP_AD` ko call karti hai. Yeh function `SEARCH_LDAP_AD` ke zariye username ka exact DN/CN dhoondta hai, phir tumhare configured AD host `172.22.20.2:389` par password verify karta hai. Isliye app ko company network/VPN se Oracle tak access chahiye, aur configured Oracle account (`DATACENT`) ko function aur `MANGA_USERS` par required access hona chahiye. `MANGA_USERS.USERNAME` mein company username aur usi row mein `ROLE`/`DEPARTMENT` set hona chahiye. User ka password app mein save nahi hota.
4. Is ZIP mein `.env` aur `.env.example` dono safe templates ke taur par included hain; actual Oracle password placeholder hai. `ORACLE_PASSWORD`, `TNS_ADMIN` aur `ORACLE_SQLPLUS_PATH` apne server ke mutabiq update karo. Actual Oracle password ZIP mein nahi hai. Pehle `npm run check` chalao, phir `npm start`; separate LDAP package/install ki zaroorat nahi. Company use ke liye app ko HTTPS reverse proxy ke peeche deploy karein, kyun ke user ka password login ke waqt server ko bheja jata hai.
5. Browser mein **[Manga Archive](https://manga-archive.sngpl.com.pk/)** (`https://manga-archive.sngpl.com.pk/`) kholein (ya local fallback `http://localhost:3002`). Jab `ORACLE_ENABLED=true` ho, login pehle `MANGA_USERS` se user/department leta hai, phir `DATACENT.AUTHENTICATE_LDAP_AD` se uske password ko verify karta hai. Local admin password ka fallback nahi hota.

`PORT` environment variable se port badal sakte hain. Agar `oracledb` Node driver maujood ho to app use karegi; warna `TNS_ADMIN` folder se Oracle Instant Client ka `sqlplus.exe` dhoondh kar query chalati hai. `APEXDB` connection ko `DATACENT` schema aur us ke existing `EASYARCPROD_DB` / `DOC5PROD_DB` database links par query access chahiye. SQL*Plus fallback ke liye `.env` mein `ORACLE_SQLPLUS_PATH` bhi de sakte hain agar `sqlplus.exe` TNS folder se do levels upar maujood na ho.

Oracle LDAP mode mein user ka password app mein save nahi hota. Password verification `DATACENT.AUTHENTICATE_LDAP_AD` se hoti hai aur user/role/department `DATACENT.MANGA_USERS` se aate hain. Admin ko tamam departments ke Manga records dikhte hain. Sirf Department Wise Record section Admin ke liye logged-in username ke apne records dikhata hai; baqi sections mein all-department Admin access waise hi rehta hai. Standard user ko apne assigned department ke tamam records aur department ke andar user-wise report totals dikhte hain. Admin ko navigation ke tamam sections milte hain. Standard User ko sirf Manga_All_Record, DEPARTMENT WISE RECORD, aur EXTENDED SEARCH milte hain; login ke baad Manga_All_Record khulta hai. Role user-management/admin controls ko bhi govern karta hai. Offline/local sample mode mein purana local sign-in behavior hi chalta hai. `.env` secrets wala file hai, usay share ya source control mein commit na karein.

## Archive data import

Admin account se **Import CSV** chunein aur header wali CSV paste karein. Yeh column names pehchanta hai:

`subject,date,folder,from,pageCount,department,subDepartment,location,username,reference,status`

Kuch APEX / archive field names bhi samjhe jaate hain, jaise `FLD16` (subject), `FLD5` (date), `FLD17` (folder), `FLD14` (from), `FLD6` (page count) aur `FLD18` (department). CSV ko Excel se UTF-8 format mein save karke khol kar copy kiya ja sakta hai. **Export CSV** se loaded local records download honge. Local data `data/store.json` mein save hota hai; is file ka backup rakh sakte hain.

## APEX export aur live Oracle mode

`f183 (1).sql` mein 31 APEX pages hain. `ORACLE_ENABLED=true` ke saath Node app actual archive rows ko `EASYARCPROD_DB` aur workflow/report values ko `DOC5PROD_DB` se read karti hai. Archive rows remote source se read-only aati hain; File In And Out aur user-role mappings DATACENT mein save hote hain. Agar Oracle mode band ho to app offline sample rows dikhati hai. Node login APEX login se alag hai.

`APEX_DEPLOYMENT.md` aur `apex-sql/` mein DATACENT ke liye APEX companion deployment, local archive cache, views, PL/SQL package, report SQL, page mapping aur optional refresh schedule diya hai. Is companion cache ko deploy karna optional hai; current Node app ke live Oracle queries is par depend nahi karte. Passwords ya production secrets export files mein na rakhein.

## Fetch performance

Dashboard par archive records ab report summary ka intezar kiye baghair pehle load hote hain. Same live records page ki result server memory mein 5 minute tak cache hoti hai. Live report totals 2 minute cache hote hain, is liye refresh par linked-database queries baar baar nahi chalti. Records page par report summary ki query ki zaroorat nahi hoti.

## Project files

- `server.js` — built-in Node HTTP server, JSON persistence, LDAP/local sign-in, authorization aur API routes.
- `public/` — responsive UI.
- `data/store.json` — pehli run par banne wala local database file.
- `APEX_DEPLOYMENT.md` / `apex-sql/` — APEX/TOAD deployment materials for DATACENT.

Yeh setup local computer par chalne ke liye tayyar hai. Doosre computers ko serve karne ke liye network binding, HTTPS, backups aur deployment security ko us environment ke mutabiq configure karna hoga.

Performance update: Manga_All_Record and Extended Search now request only the small department/location filter list instead of the full report; Department Wise Record uses a purpose-built aggregate query rather than loading the full dashboard report.


Database performance changes: record queries now build only the filters actually selected, fetch 10 rows initially, and skip the expensive exact COUNT scan on Extended Search. Admin filter dimensions load after records appear; standard users reuse their assigned department instead of scanning all department/location values. Department aggregates use a focused cached query. If first-ever fetch is still slow after this change, the remaining delay is likely Oracle database-link/query execution; ask the DBA to review the execution plan and indexes on the source archive DOCID/department and DOC14 DOCID/FLD21 columns.


Reporting/login-state correction: Admin Progress Report queries aggregate all departments; standard Users remain scoped to their assigned department. Department Wise Record is always limited to the currently signed-in username. On login/logout the browser clears prior account view state and ignores late responses from the previous session, so the next user's page cannot inherit the previous user's filters or report data.


Fast repeat login: the server keeps a bounded `data/live-cache.json` snapshot for the authenticated user's role, username and department. The successful login response only returns that same user's cached first page and dashboard data; the page paints it immediately, then refreshes current Oracle data in the background. Filtered searches never overwrite the base first-page cache. Cache files are generated on the server and are not included in the ZIP.


## Run in the Windows background (one-time setup)

The app does not need an open Command Prompt. On the Windows host PC, extract the project into a permanent folder, check `.env` and Oracle paths, then double-click `Install-MangaArchive-Background.bat` once. Pehle included `.env` mein `ORACLE_PASSWORD` ko DATACENT Oracle password se badlo aur `TNS_ADMIN`/`ORACLE_SQLPLUS_PATH` paths verify karo. Installer configuration validate karega. Phir koi Windows password prompt nahi aayega. Yeh hidden per-user task that starts when your Windows account signs in. Keep the host account signed in while staff use the app; Windows sign-out stops a per-user task until the next sign-in.

After setup, the Node process runs hidden in the background, restarts after an unexpected exit, and starts again after a PC reboot. Open the existing site on the host or company LAN using the `PORT` in `.env` (included config uses port 3002). Use `MangaArchive-Background-Status.bat` to check the task and local HTTP response, `Stop-MangaArchive-Background.bat` to stop it, and `Start-MangaArchive-Background.bat` to start it. Use `Uninstall-MangaArchive-Background.bat` only to remove automatic startup. Logs are written to `logs\server-background-*.log`. Keep the PC powered on and connected to the company network for staff access.

This uses Windows Task Scheduler as a hidden, restartable background task, not a third-party service wrapper. If company policy blocks startup tasks or the account password changes, reinstall/update the task with the new Windows credentials.

Oracle path setup note: the installer no longer assumes `C:\Oracle\network\admin`. It searches the documented Instant Client locations for `sqlplus.exe` and the exact `ORACLE_CONNECT_STRING` alias in `tnsnames.ora`; if needed, a folder picker lets you select that file's directory and the installer updates `.env`.
