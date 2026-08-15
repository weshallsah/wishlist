# Wish List — design

Date: 2026-08-15
Status: validated with user

## Goal

A React web app called **Wish List** backed by the user's Google Sheet.
The user can view their wishlist, add/edit items, and check items off;
all changes sync to the sheet. The sheet remains the source of truth and
can still be edited directly in Google Sheets.

## Decisions (confirmed with user)

- **Access**: read + add/edit/check-off (not read-only).
- **Sheet**: starting fresh; standard column layout.
- **Columns**: `Id | Item | Price | Link | Priority | Bought | Added`.
- **Connection**: Google Apps Script bound to the sheet, deployed as a
  web app ("Anyone" access). No API keys or OAuth in the browser.
- **Local mode**: until a script URL is configured, the app stores items
  in `localStorage` so it is usable immediately.

## Architecture

- **Frontend**: existing Vite + React 19 + TypeScript scaffold.
  - `src/types.ts` — `WishItem` model.
  - `src/api.ts` — data layer with two backends behind one interface:
    localStorage (default) and the Apps Script web app (when a URL is
    saved in settings).
  - `src/App.tsx` — header with sync status, add/edit form, filters
    (all / wanted / got), item cards with priority badge, price, link,
    bought checkbox; collapsible settings panel to paste the script URL.
- **Backend**: `apps-script/Code.gs` — `doGet` returns all rows as JSON;
  `doPost` handles `add` / `update` / `delete` and returns the updated
  list. Auto-creates the `Wishlist` tab with headers on first use.
- **CORS note**: POSTs are sent with no custom headers (simple request,
  JSON string body) because Apps Script web apps do not answer CORS
  preflights.

## Error handling

- Fetch failures surface a dismissible error banner; the list keeps its
  last known state.
- Every mutation response returns the full item list, which replaces
  local state (no drift between app and sheet).

## Out of scope (YAGNI)

Multi-user auth, images, categories, drag-to-reorder, offline queueing.
