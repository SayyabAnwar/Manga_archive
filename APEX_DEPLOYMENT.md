# Manga Archive APEX deployment

This is the APEX companion implementation for the exported Application 183. It is designed for the existing `DATACENT` schema and its established links. The export already creates `MANGA_USERS` and the legacy `FILE_TRACKING` table, so the scripts preserve those tables and add a read-only archive metadata cache plus an append-only movement log.

## What comes from which database

The export uses **both** database links. The archive register is read from `MA_STORE_SAYYAB_DB_PROD_SA_9` and `DOC14` through `EASYARCPROD_DB`. Workflow items still in circulation are read from `DLCFILE`, `DLCFIELD`, `DLCFILEUSERDATA`, and `DLCWORKFLOWSTEP` through `DOC5PROD_DB`. Do not redirect the archive register to DOC5PROD_DB; it is not its source in the APEX export.

The cache contains document metadata only. It does not copy `PDF_FILE` or document images. APEX reads archived rows from local indexed tables for quick reports, while the pending-work KPI stays live. Archive records remain read-only in this application. File movement events and user/department mappings are local DATACENT data.

## Files and run order

Run these in TOAD while connected as `DATACENT`, after taking the normal schema backup and confirming the target environment:

1. `apex-sql/00_preflight.sql` — read-only schema, link, and object checks. It prints failures rather than modifying links.
2. `apex-sql/01_local_schema.sql` — once only; creates the cache, departments, movement log, refresh/user audit objects, and audit triggers.
3. `apex-sql/02_views.sql` — creates the report views.
4. `apex-sql/03_manga_archive_pkg.sql` — compiles the refresh and movement package.
5. In TOAD, run `BEGIN MANGA_ARCHIVE_PKG.REFRESH_ARCHIVE_CACHE; END; /` once, then inspect `MANGA_SYNC_AUDIT` and row counts. This first full remote read can take time. Do not schedule it until the first load succeeds and the DBA has reviewed the load duration.
6. `apex-sql/04_apex_region_sources.sql` — copy the relevant SQL into the existing APEX regions/processes listed below.
7. Run `apex-sql/06_post_deploy_checks.sql` and review all object statuses, row totals, department totals, refresh audit, and the live pending workflow result.
8. Optionally, after DBA approval, run `apex-sql/05_optional_refresh_job.sql` to refresh every 15 minutes. Change the interval to match the archive's update rate.

`01_local_schema.sql` is intentionally a one-time create script, not a destructive migration. If any newly named object already exists, stop and inspect it instead of dropping it. The scripts do not create, replace, or drop a public database link. Preflight verifies the links already configured for DATACENT. The connection secret is not included; use the existing database link credential and store Oracle login secrets in an approved secret manager, never in the application export or source files.

## Page mapping from the export

| APEX page | Export page name | Configuration |
|---|---|---|
| 20 | Manga Archive | KPI cards from local cache plus `VW_MANGA_PENDING_SUMMARY`; department chart from `VW_MANGA_ARCHIVE_DEPT`. Cache refresh timestamp should be displayed. |
| 2 | Manga_All_Record | Interactive Report or read-only Interactive Grid using the Page 2 query in `04_apex_region_sources.sql`. Set pagination, column filters, and sorting. Keep DML disabled because source archive rows are remote and owned by the archive system. |
| 5 | Progress Report | Daily, department, and user reports from the local cache queries; pending KPI from DOC5PROD. |
| 24 | File In And Out | Use the append-only `MANGA_MOVEMENT_LOG` report and the supplied `MANGA_ARCHIVE_PKG.LOG_MOVEMENT` page process. Each check-in or check-out is a new row. |
| 21 | DEPARTMENT WISE RECORD | Filter the cached archive with `P21_DEPARTMENT`; enforce the role and department predicate in the region query. |
| 23 | EXTENDED_SEARCH | Use the bind-variable query with department, sub-department, date range, and text search. Submit the page on Search. |
| 11 | Manga_User_Management | Admin-only report/editable grid for `USER_ID`, `USERNAME`, `ROLE`, `DEPARTMENT`, and `SECTION`. Never select or display the legacy `PASSWORD` column. |

In APEX Shared Components, create an **Admin** authorization scheme based on the current `:APP_USER` row in `MANGA_USERS`. Apply it to Page 11 and any user/department maintenance. Set session state protection for filter items, use bind variables as shown, and retain APEX's built-in escaping for report columns. The SQL in this package does not replace APEX page authorization.

## APEX processes and operations

- Add an admin-only button on Page 20 named **Refresh archive cache**, with a PL/SQL process that calls `MANGA_ARCHIVE_PKG.REFRESH_ARCHIVE_CACHE`. This process commits as a standalone maintenance transaction; do not call it from a page that also saves user form data.
- Configure the Page 24 movement form to use `MANGA_ARCHIVE_PKG.LOG_MOVEMENT`. It validates the action, file name, page count, and APEX user mapping, then records an append-only movement. Disable the old automatic DML process that writes the same form to `FILE_TRACKING`; retain the legacy report separately if users need old entries.
- `MANGA_USERS` is a role/department mapping table from the export, not the APEX authentication store. Authenticate with APEX accounts/SSO and map the resulting APEX username to `MANGA_USERS.USERNAME`. The package intentionally never reads its legacy password column. Its trigger audits role/department changes without copying password values.
- Cache refresh keeps the prior committed snapshot if a remote query fails. `MANGA_SYNC_AUDIT` records success and failure; show the newest successful `FINISHED_AT` to APEX users so they can tell how fresh the snapshot is.

## Database-link and performance notes

Run `00_preflight.sql` first. It must report connectivity to both existing links and one-row access to the referenced remote objects. If a link is absent or remote grants are missing, the DBA for the source database must provision it and grant the link account `SELECT` on the exact source objects. Prefer a **private** link owned by DATACENT over a public link when the current architecture permits it. Do not run `DROP PUBLIC DATABASE LINK` as a routine deployment step; replacing a shared public link can break other applications.

Indexes in `01_local_schema.sql` accelerate APEX filters after data is cached. They cannot speed up a query executing on the remote database. If a cold full cache refresh remains slow, have the source DBA inspect the remote execution plan and confirm usable indexes on the source join/filter keys (including the archive DOCID keys and the DOC5 workflow/field join keys). Do not add indexes to the remote archive without its owner's review. A SQL*Net or APEX request timeout cannot make a slow remote query return sooner; it only bounds how long a caller waits.

## Validation before production

The SQL was written against the columns and page sources visible in the supplied APEX export, but it has not been compiled on the production Oracle server. Validate it first in a DATACENT clone with the same Oracle version, link definitions, object grants, and source column types. In particular, confirm the remote type of `MA_STORE_SAYYAB_DB_PROD_SA_9.FLD5` is DATE-compatible and that one DOC14 row per DOCID is the intended join. Compare cached totals to the existing APEX reports, review the refresh execution plan and undo/redo impact, then approve the schedule with the DBA.

The original APEX export contains 31 pages and many unrelated DATACENT objects in its supporting-object script. Import the application export into the intended workspace/schema; do not run its broad supporting-object install against production without reviewing it. These companion scripts add only the Manga Archive-specific cache, movement, audit, view, and package objects.
