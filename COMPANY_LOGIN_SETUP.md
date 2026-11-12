# Company LDAP login setup

This project delegates password verification to the Oracle function you supplied: `DATACENT.AUTHENTICATE_LDAP_AD`. It does not make a separate LDAP connection. That function calls `SEARCH_LDAP_AD` and then authenticates against the configured AD host/port.

## Configure

1. Run the app on a company-managed computer connected to the corporate network/VPN and able to connect to the Oracle service.
2. Open `.env`, replace `ORACLE_PASSWORD` with the DATACENT Oracle account password. Verify `TNS_ADMIN`, `ORACLE_SQLPLUS_PATH`, and `ORACLE_CONNECT_STRING` on that computer. Never put the password into source control or share it in chat/email.
3. Confirm the Oracle account can read `MANGA_USERS` and execute `DATACENT.AUTHENTICATE_LDAP_AD`. Because the connection user is DATACENT, it should be the owner, but the DBA should verify grants/definer rights.
4. Confirm every allowed username has exactly one `MANGA_USERS` row. `USERNAME` must match the login name; `ROLE` controls app administration, and `DEPARTMENT` scopes archive rows.
5. Put the app behind HTTPS before real users sign in. The supplied Oracle function uses AD port 389; ask IT whether its Oracle-to-AD connection is protected by the company network/security policy. Do not change the function or disable certificate checks without IT approval.
6. Run `npm run check`, then `npm start`. With default included config, browse to `http://localhost:3002` for local testing only. Use the HTTPS company URL for staff.

## Login sequence

1. App reads username/role/department from `MANGA_USERS`. Missing or duplicate usernames are rejected.
2. App sends the submitted username/password as bound values through the DATACENT Oracle connection and calls `DATACENT.AUTHENTICATE_LDAP_AD`.
3. Oracle runs the function's `SEARCH_LDAP_AD` lookup and password check. True permits login; false rejects it.
4. The password is not written to the app's JSON store. Archive queries are constrained server-side by role: Admin sees all departments in archive views, while the Admin-only Department Wise Record page scopes its breakdown to the logged-in username. Standard users see every archive row in their assigned `MANGA_USERS.DEPARTMENT`, with user-wise report totals.

## Important

The project can be syntax-checked here, but it cannot be live-tested against the company's private Oracle/AD network. Do the first successful/failed password tests with IT on the company host. Keep a backup of the original project before deployment.

## If the login reports an error

The login page now reports a safe diagnostic without echoing the employee password. Match its Oracle error code to the message:

- `ORA-01017` / `ORA-28000`: check the app's DATACENT Oracle account settings, not the LDAP password.
- `ORA-12154` / `ORA-12514` / `ORA-12541` / `ORA-12170`: verify the Oracle service alias, `TNS_ADMIN`, SQL*Plus path, and corporate VPN/network.
- `PLS-00201` / `ORA-06550` / `PLS-00306`: have the DBA check that `DATACENT.AUTHENTICATE_LDAP_AD` is callable by the configured Oracle account and the function signature matches.
- `ORA-24247` / `ORA-29260` / `ORA-29273`: DBA/IT should check Oracle database ACL/network policy to AD `172.22.20.2:389`.
- “Username or password is incorrect”: check the exact `MANGA_USERS.USERNAME`, then have IT verify `SEARCH_LDAP_AD` finds the expected DN/CN and the company password is accepted.

Do not send anyone the employee password or the real `.env` file. Share only the displayed Oracle error code and the matching server log line after removing sensitive values.

## Role-based navigation

Admins can access every navigation section. Standard users only see `Manga_All_Record`, `DEPARTMENT WISE RECORD`, and `EXTENDED SEARCH`, and land on `Manga_All_Record` after login. The app also redirects standard users away from any other UI page.

Department Wise Record now uses a small aggregate query for the signed-in user's allowed scope, instead of running all report/dashboard queries. The records/search pages load only their filter dimensions.

Admin Progress Report is workspace-wide, while the Department Wise Record page is filtered to the exact signed-in username for both Admin and User roles. Session changes clear old in-memory view data and late requests from the previous login are ignored.

Repeat-login cache is server-side and keyed to the authenticated username, role and department. The cached first page appears immediately and refreshes from Oracle; filtered requests cannot overwrite it. The generated live-cache file stays on the server and must be protected like company data.

## Keep the app running in the background

Run `Install-MangaArchive-Background.bat` one time on the permanent Windows host. Enter the Windows account password when Windows asks; do not enter LDAP/Oracle credentials. Task Scheduler then starts the app at boot, without an open console, and restarts Node if it exits. `MangaArchive-Background-Status.bat`, `Start-MangaArchive-Background.bat`, and `Stop-MangaArchive-Background.bat` check/control it. The host PC must stay powered on and connected to the LAN/VPN.


The current background-run package includes a safe `.env` template (placeholder password only). Before installation, set the DATACENT Oracle DB password locally and verify `TNS_ADMIN` / `ORACLE_SQLPLUS_PATH`. The installer stops with a clear message if `.env` is missing, the password is still a placeholder, or Oracle paths do not exist.

Oracle path setup note: the installer no longer assumes `C:\Oracle\network\admin`. It searches the documented Instant Client locations for `sqlplus.exe` and the exact `ORACLE_CONNECT_STRING` alias in `tnsnames.ora`; if needed, a folder picker lets you select that file's directory and the installer updates `.env`.
