# Change: click a department in the pie chart

On the **Manga Archive** dashboard (and the Department-wise chart on **Progress Report**), you can now click
a department in the pie chart. Click either the **coloured slice** or the **name in the list on the right**.

What happens:
1. The **Manga_All_Record** page opens.
2. The **Department** drop-down already shows the department you clicked.
3. The records are already filtered. You do not need to press **Apply filters**.

Files changed (nothing else was touched):
- `public/app.js`    : `donut()` now stores each slice; new functions `deptOptions()`, `openDeptRecords()`, `wireDonut()`
- `public/styles.css`: hand cursor and hover colour for the department names

How to use: stop the server, replace the folder (or just these two files), start the server again,
then press Ctrl+F5 in the browser so the new `app.js` is loaded.
