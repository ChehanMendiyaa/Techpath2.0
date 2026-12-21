# TechPath – Dynamic A/L Technology Resource Hub

A full-stack educational resource platform for Sri Lankan G.C.E. Advanced Level (A/L) Technology students, powered by **Node.js, Express, and MongoDB Atlas**.

Study materials (Google Drive links) and university degree pathways are served dynamically from MongoDB, and the built-in **Admin & Uploader Panel** (`/admin`) lets admins manage content, create uploader accounts, and monitor website traffic & visitor IPs.

---

## Features

- **Fully Dynamic Catalog:** All study materials and university courses live in MongoDB (no hardcoded `resources.js`).
- **Role-Based Admin Panel (`/admin`):**
  - **Admin** — Full access: dashboard analytics, live traffic & IP logs, unique IP aggregation, CSV export, user management, study materials CRUD, universities & courses CRUD, and site/privacy settings.
  - **Uploader** — Can log in, upload new study materials (Google Drive URLs), and edit/delete their own uploads.
- **Traffic & Visitor IP Analytics:** Logs visitor IP, page/path, referrer, browser/OS/device, resource clicks, timestamp, and optional approximate location (country/city/ISP) with:
  - Live toggle to enable/disable IP logging
  - Configurable retention days (MongoDB TTL auto-cleanup; `0` = keep forever)
  - Optional dismissible privacy notice toast for visitors
  - CSV export & manual cleanup of old logs
- **Zero File Storage Cost:** Study materials continue using Google Drive URLs, while clicks are counted and logged via `/api/resources/:id/open`.
- **Responsive Public Site:** Landing page, paginated/searchable library (`resources.html`), subject views (`subject.html`), and university pathways (`university.html`).

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Move/copy shared static assets into `public/` (if not already present)
```bash
cp styles.css techpath.png public/
```
*(On Windows PowerShell: `Copy-Item styles.css, techpath.png public\`)*

### 3. Configure `.env`
Copy `.env.example` to `.env` and fill in your MongoDB Atlas URI and a strong random `JWT_SECRET`:
```env
PORT=3000
NODE_ENV=development
TRUST_PROXY=true
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/techpath?retryWrites=true&w=majority
JWT_SECRET=your-long-random-secret-key
ADMIN_NAME=TechPath Admin
ADMIN_EMAIL=admin@techpath.site
ADMIN_PASSWORD=ChangeMeStrong!2026
```

### 4. Seed MongoDB from legacy `resources.js`
This safely imports all 333 study resources and 11 universities into MongoDB (cleaning trailing spaces, normalizing `/drive/u/4/`, and fixing known year typos) and creates the initial Admin account:
```bash
npm run seed
```
*(The seed script is idempotent — running it again skips existing items.)*

### 5. Run the server
```bash
npm run dev    # development with auto-reload
npm start      # production
```
- Public site: `http://localhost:3000`
- Admin / Uploader Panel: `http://localhost:3000/admin`

---

## Key API Routes

| Access | Route | Purpose |
| --- | --- | --- |
| Public | `GET /api/meta` | Resource types, subjects, mediums, year range & counts |
| Public | `GET /api/settings/public` | Banner & privacy notice settings |
| Public | `GET /api/resources` | Search, filter, sort & paginate study materials |
| Public | `GET /api/resources/:id/open` | Increment click count, log IP, redirect to Google Drive |
| Public | `GET /api/universities` / `:code` | List universities & degree courses |
| Auth | `POST /api/auth/login`, `logout`, `GET /me`, `PUT /password` | Session auth (HttpOnly JWT cookie) |
| Uploader/Admin | `GET/POST/PUT/DELETE /api/materials` | Manage study materials (uploaders edit/delete own) |
| Admin | `GET /api/admin/overview` | Dashboard KPIs, 14d chart, top pages/IPs/countries |
| Admin | `GET/DELETE /api/admin/traffic`, `/ips`, `/export` | Traffic & visitor IP logs + CSV export |
| Admin | `GET/POST/PUT/DELETE /api/admin/users` | Create & manage uploader/admin accounts |
| Admin | `GET/POST/PUT/DELETE /api/admin/universities` | Manage universities & courses |
| Admin | `GET/PUT /api/admin/settings` | Toggle IP logging, retention, geo lookup & banner |

---

## Deployment Notes

- Deploy to any Node.js host (Render, Railway, Fly.io, VPS) with `MONGODB_URI`, `JWT_SECRET`, `NODE_ENV=production`, and `TRUST_PROXY=true`.
- Keep `TRUST_PROXY=true` behind Cloudflare/Render/Nginx so visitor IPs reflect the real client IP (not the proxy's IP).
- MongoDB Atlas: allow your host's outbound IP (or `0.0.0.0/0` with strong credentials) in **Network Access**.
- Remember to remove the legacy root static files (`index.html`, `resources.js`, etc.) once verified inside `public/`, and keep `.env` out of Git.

---

## License

MIT License
