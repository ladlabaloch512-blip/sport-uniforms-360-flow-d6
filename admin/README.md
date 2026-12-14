# Sport Uniforms 360 admin

Static admin UI, no build step. Open `index.html` through a web server
(GitHub Pages, Hostinger, or a local static server). Opening it as a
`file://` page will not work because the seed is fetched as JSON.

## Modes (config.js)

- `mode: "preview"` (default): clearly labelled preview. Login checks the
  salted SHA-256 hash in `../data/seed.json` in the browser. Data lives in
  this browser only: localStorage for the document, IndexedDB
  (`su360-admin` database, `images` store) for uploaded images up to 1.5 MB.
  First run seeds from `../data/seed.json`. Backup module can reset to seed.
- `mode: "api"`: production. Set `apiBase` to the deployed
  `backend/api.php` URL. Login is a server session (httponly cookie),
  writes carry an `X-CSRF-Token` header, uploads go to the server, and a
  temporary password forces a change screen before anything else.

The temporary admin password is in
`../../handover/CREDENTIALS-FOR-SNOW.txt` (Snow only). It is not in this
folder and must not be pasted into chats, docs or the client handover.

## localStorage keys (preview integration contract)

- `su360.admin.data.v1` - full admin document (includes users, inbox,
  activity log). Admin-internal; the storefront must not read this.
- `su360.storefront.override.v1` - **the storefront-readable override.**
  Written on every admin save. Same schema as `../data/seed.json` minus
  `users`, `activityLog`, `quotes`, `newsletterSubscribers`, plus
  `meta.overrideUpdatedAt`. Storefront integration: if this key exists,
  render from it; otherwise fall back to `data/seed.json`. Draft products
  are included with `status: "draft"` and must be hidden by the storefront.
  Image paths are relative to the `flow-d6/` root; `idb:<id>` paths resolve
  from the `su360-admin` IndexedDB `images` store on the same origin.
- `su360.submissions.v1` - **storefront writes, admin reads.** The quote
  form and newsletter form append here in preview mode:
  `{ "quotes": [ {id, name, email, phone, sport, quantity, notes,
  status: "new", createdAt} ], "newsletter": [ {id, email, createdAt} ] }`.
  The admin merges new entries into the Quote Inbox and Newsletter modules
  on load and login. In production the same forms POST to
  `api.php?action=quote` and `api.php?action=newsletter` instead.
- `su360.admin.session.v1` (sessionStorage) - preview login session.

## Modules

Dashboard (real counts), Products (search, category/status filters, bulk
status/delete, duplicate, image upload + reorder, media picker, sizes,
colours, specs, featured, sort, price fields), Categories, Home Sections
(order, visibility, heading, kicker, cards shown), Hero Slides, Sport
Tiles, Reviews (sample flag), Blog / Guides, FAQ, Pages (About, Ordering
steps, Size Guide rows, Contact, index pages, footer), Quote Inbox
(status workflow), Newsletter (CSV export), Media Library (upload, search,
copy path, delete, picker reuse), Settings (identity, WhatsApp, email,
socials, announcement bar, SEO, price display toggle), Users (add,
deactivate, delete, reset password, change own password), Backup
(export/import JSON, reset to seed), Activity Log.

## What preview mode can and cannot prove

Can prove: the full editing workflow, persistence in one browser, the
override document shape, validation, and the UI on phone/tablet/desktop.
Cannot prove: multi-user or cross-device behaviour, real password security
(the preview hash check is client-side by design and labelled as such),
server upload handling, email delivery, or anything customer-facing. Those
are proven against the PHP backend in API mode.
