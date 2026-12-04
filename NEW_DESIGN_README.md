# NEW DESIGN v3 + SPEED UPDATE

## What is new in v3
1. Manga_All_Record paging (Next / Previous) is now fast
   - Records are sorted by DOCID (newest first) and Next uses a "keyset" cursor (WHERE DOCID < last page's last DOCID)
     instead of OFFSET, so page 50 costs the same as page 2.
   - The server loads the NEXT page in the background while you read the current one, and the browser also keeps
     a short page cache, so Next / Previous normally open instantly.
   - Only the table is repainted (not the whole app), with a thin loading bar while a page is fetched.
   - If Oracle ever rejects the new query form, the app automatically uses the previous query.
2. Other pages: department list and locations now come from the already-cached archive query (no extra remote scan);
   user and file in/out lists are cached for a few seconds and cleared automatically after any change.
3. Pending files: a file is now counted as pending only if it has pending pages. 0 pending pages => 0 pending files
   (dashboard, progress report and department summary).
4. Admin login opens the Dashboard first (other users open Manga_All_Record).
5. Sign out closes the account dialog immediately.
6. The "APEX connected" strip on the Dashboard was removed. The connection status now shows in ONE place only:
   the box at the bottom of the left navigation (APEX connected / Oracle not connected / Sample mode).
7. Animated icons everywhere: sidebar (animate on hover, active item keeps moving), stat cards, top bar buttons,
   action buttons (export, add, refresh, next/previous, edit, delete...), page header and login form.

## From v2 (still included)
Merged Oracle queries, stale-while-revalidate cache, login warm-up, progressive Progress Report,
real "Manga scan username" chart (SCAN_USERNAME), animated login, dark top bar, Workflow Designer, AI bot.

## Recommended once
Double-click Install-Oracle-Driver.bat (needs internet) and restart. Without it the app still works through SQL*Plus.

## Rollback
*.pre-redesign files are the ORIGINAL files from before the redesign. .env, data and LDAP login are untouched.
