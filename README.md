# 🎁 Wish List

A small React app for keeping a wishlist, backed by your own Google Sheet.
Add items, set a priority, link to the product, and check things off when
you get them — every change syncs to the sheet, and you can still edit
the sheet directly in Google Sheets.

Until you connect a sheet, the app runs in **local mode** and saves your
items in the browser, so it works out of the box.

## Run it

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

## Connect your Google Sheet (~2 minutes)

1. Go to [sheets.new](https://sheets.new) to create a new spreadsheet.
   Name it anything you like (e.g. "My Wish List"). You don't need to
   add any columns — the script creates them for you.
2. In the sheet, open **Extensions → Apps Script**.
3. Delete the placeholder code and paste in the entire contents of
   [apps-script/Code.gs](apps-script/Code.gs). Save (Ctrl+S).
4. Click **Deploy → New deployment**, choose type **Web app**, and set:
   - **Execute as**: Me
   - **Who has access**: Anyone
5. Click **Deploy**, authorize when asked (it only touches this one
   spreadsheet), and copy the **Web app URL** (ends in `/exec`).
6. In the Wish List app, click the **"○ Local only"** chip in the top
   right, paste the URL, and hit **Save & sync**. The chip turns green:
   **● Synced with Google Sheets**.

The script creates a `Wishlist` tab with columns
`Id | Item | Price | Link | Priority | Bought | Added`. Don't edit the
`Id` column; everything else is fair game to edit straight in the sheet.

> **Note**: the web app URL lets anyone who has it read and edit this
> one wishlist sheet, so only share it with people you'd share the list
> with. If it ever leaks, in Apps Script use
> **Deploy → Manage deployments** to archive the deployment and create a
> new one (new URL).

### If you make changes to Code.gs later

Redeploy via **Deploy → Manage deployments → ✏️ Edit → Version: New
version → Deploy**. The URL stays the same.

## Currency

Prices display with `₹` by default. To change it, edit the `CURRENCY`
constant at the top of [src/App.tsx](src/App.tsx).

## How it works

- [src/api.ts](src/api.ts) — one data interface, two backends:
  `localStorage` (local mode) or the Apps Script web app (when a URL is
  saved in settings).
- [apps-script/Code.gs](apps-script/Code.gs) — `doGet` returns the sheet
  rows as JSON; `doPost` handles add / update / delete and returns the
  updated list.
- [src/App.tsx](src/App.tsx) — the UI: add/edit form, filters
  (all / still wanted / got), priority badges, and a running total of
  un-bought items.
