<div align="center">
  <img src="public/techpath.png" alt="TechPath Logo" width="140" />

  # TechPath

  **Free Sri Lankan G.C.E. A/L Technology Resource Hub**

  Past papers, textbooks, teachers' guides, model papers, and state university degree pathways — powered by **Node.js, Express, and MongoDB Atlas**.

  [Website](https://techpath.site) · [Contact](mailto:contact@techpath.site) · [Developer (@mantexz)](https://github.com/mantexz)
</div>

---

## Overview

**TechPath** is a full-stack educational resource platform built for Sri Lankan G.C.E. Advanced Level (A/L) Technology stream students covering **Engineering Technology (ET)**, **Science for Technology (SFT)**, **Information & Communication Technology (ICT)**, **Bio Systems Technology (BST)**, and **Agricultural Science (AGRI)**.

All study materials (hosted as Google Drive links), subjects, resource types, mediums, site settings, and state university degree pathways are stored in **MongoDB** and managed through a built-in **Admin & Uploader Console** (`/admin`).

---

## Key Features

- **Dynamic Resource Catalog:** Study materials, subjects, types, mediums, and university pathways are served dynamically from MongoDB with zero external file-storage cost.
- **Clean URLs & Server-Side SEO:**
  - Clean routes (`/`, `/resources`, `/resources/:id`, `/subjects/:slug`, `/universities`, `/universities/:code`) with `301` redirects from legacy `.html` paths.
  - Per-route server-injected `<title>`, `<meta name="description">`, canonical URLs, Open Graph, Twitter Cards, and JSON-LD structured data (`WebSite`, `EducationalOrganization`, `CollectionPage`, `CollegeOrUniversity`, `LearningResource`, `BreadcrumbList`, `ItemList`) via [`src/utils/seo.js`](src/utils/seo.js).
  - Dynamic `/sitemap.xml` (using real MongoDB `updatedAt` timestamps) and `/robots.txt`.
- **Dedicated Subject & Resource Pages:**
  - Subject rooms (`/subjects/:slug`) with unique metadata, dynamic medium/year statistics, live search/type filtering, and crawlable links to every resource.
  - Individual resource pages (`/resources/:id`) with metadata, related materials, and click-tracked Google Drive redirects (`/api/resources/:id/open`).
- **Role-Based Admin & Uploader Panel (`/admin`):**
  - **Admin:** Overview KPIs, 14-day traffic chart, device/browser/country/IP analytics, filterable traffic logs, CSV export, user management (`admin` & `uploader` accounts), study materials CRUD, universities & courses CRUD, maintenance mode, notification banner, and privacy settings.
  - **Uploader:** Can sign in, upload new Google Drive study materials, and edit/delete their own uploads.
- **Traffic & Visitor IP Analytics:** Non-blocking logging of page views and resource clicks with UA parsing (browser/OS/device), optional reverse-proxy or `ip-api.com` geo lookup, configurable MongoDB TTL retention (`0` = keep forever), and an optional dismissible visitor privacy notice.
- **Maintenance Mode & Branded Status Pages:** Live toggleable `503` maintenance page (`/maintenance`) plus branded `403` and `404` pages (admins bypass maintenance mode to preview the site).
- **Security Hardening:** Helmet CSP headers, `express-rate-limit` on global API and login routes, `bcryptjs` password hashing, HttpOnly `tp_token` JWT cookies, input/URL/regex validation, and CSV formula-injection protection.

---

## Tech Stack

- **Backend:** Node.js (`>=18.0.0`), Express `4`, Mongoose `9` (MongoDB Atlas)
- **Security & Auth:** Helmet, CORS, `express-rate-limit`, `cookie-parser`, `jsonwebtoken`, `bcryptjs`
- **Frontend:** Vanilla HTML5, CSS3, and ES6+ JavaScript (`public/`)

---

## Project Structure

```text
Techpath/
├── server.js                    # Express app, security middleware, SEO & clean page routes
├── package.json
├── .env.example                 # Environment variable template
├── scripts/
│   └── seed.js                  # Idempotent DB seeder (settings, subjects, types, mediums, admin)
├── src/
│   ├── config/
│   │   └── db.js                # MongoDB Atlas connection setup
│   ├── middleware/
│   │   ├── auth.js              # JWT cookie/bearer verification & role guards
│   │   ├── errorHandler.js      # Centralized Express/Mongoose error responses
│   │   ├── maintenance.js       # 503 Maintenance mode guard
│   │   └── trafficLogger.js     # Async pageview & resource click logger
│   ├── models/
│   │   ├── Medium.js
│   │   ├── Resource.js
│   │   ├── ResourceType.js
│   │   ├── Setting.js
│   │   ├── Subject.js
│   │   ├── TrafficLog.js
│   │   ├── University.js
│   │   └── User.js
│   ├── routes/
│   │   ├── admin.js             # Overview analytics, traffic logs, users & settings APIs
│   │   ├── auth.js              # Login, logout, current user & password update
│   │   ├── materials.js         # Study materials CRUD (Admin + Uploader)
│   │   ├── public.js            # Public metadata, settings, resources & universities APIs
│   │   └── universities.js      # Universities & degree courses management APIs
│   └── utils/
│       ├── geoLookup.js         # Client IP extraction & optional geo lookup
│       ├── parseUserAgent.js    # Browser, OS & device parser
│       ├── seo.js               # Server-side SEO HTML injection, sitemap.xml & robots.txt
│       ├── settingsCache.js     # 15s in-memory site settings cache
│       └── validate.js          # URL, Drive URL, email, ObjectId, regex & CSV helpers
└── public/
    ├── index.html               # Landing page
    ├── resources.html           # Searchable & paginated resource library
    ├── resource.html            # Individual resource detail page
    ├── subject.html             # Subject materials room
    ├── university.html          # State universities & degree pathways
    ├── admin.html               # Admin & Uploader Console
    ├── 403.html / 404.html / maintenance.html
    ├── styles.css / status-pages.css / admin.css
    ├── common.js / app.js / library.js / subject.js / university.js / admin.js
    └── techpath.png             # Brand logo & Open Graph image
```

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and fill in your values:
```bash
cp .env.example .env
```
*(Windows PowerShell: `Copy-Item .env.example .env`)*

```env
PORT=3000
NODE_ENV=development
SITE_URL=https://techpath.site
TRUST_PROXY=true

MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/techpath?retryWrites=true&w=majority

JWT_SECRET=replace-with-a-long-random-secret-key
JWT_EXPIRES_IN=7d

ADMIN_NAME=TechPath Admin
ADMIN_EMAIL=admin@techpath.site
ADMIN_PASSWORD=ChangeMeStrong!2026

IP_LOGGING_ENABLED=true
IP_RETENTION_DAYS=90
ENABLE_GEO_LOOKUP=false
```

### 3. Seed MongoDB
Creates default site settings, subjects (`ET`, `SFT`, `ICT`, `BST`, `AGRI`), resource types, mediums, and the initial admin account (and imports a legacy `resources.js` if present):
```bash
npm run seed
```
*(The seed script is idempotent — running it again skips existing items.)*

### 4. Start the server
```bash
npm run dev    # development with Node --watch
npm start      # production
```

- **Public site:** `http://localhost:3000`
- **Admin / Uploader Console:** `http://localhost:3000/admin`

---

## Public & API Routes

### Web Pages
| Route | Description |
| --- | --- |
| `GET /` | Homepage with subjects, latest resources, study steps & contribution callout |
| `GET /resources` | Paginated, searchable & filterable Resource Library |
| `GET /resources/:id` | Individual study resource page with Drive link & related materials |
| `GET /subjects/:slug` | Subject collection page (`et`, `sft`, `ict`, `bst`, `agri`) |
| `GET /universities` / `:code` | Sri Lankan state universities & offered technology degree courses |
| `GET /admin` | Admin & Uploader Console |
| `GET /sitemap.xml` | Dynamic XML sitemap generated from MongoDB |
| `GET /robots.txt` | Dynamic crawler rules pointing to `/sitemap.xml` |

### API Endpoints
| Access | Route | Purpose |
| --- | --- | --- |
| Public | `GET /api/health` | Health check |
| Public | `GET /api/meta` | Subjects, resource types, mediums, year range & counts |
| Public | `GET /api/settings/public` | Public banner, maintenance status & privacy notice settings |
| Public | `GET /api/resources` | Search, filter, sort & paginate published resources |
| Public | `GET /api/resources/:id/open` | Increment click count, log event & redirect to Google Drive |
| Public | `GET /api/universities` / `:code` | List published universities & degree courses |
| Auth | `POST /api/auth/login`, `logout`, `GET /me`, `PUT /password` | Session authentication (`tp_token` HttpOnly cookie) |
| Auth | `GET/POST/PUT/DELETE /api/materials` | Manage study materials (uploaders edit/delete own) |
| Auth | `GET/POST/PUT/DELETE /api/manage/universities` | Manage universities & degree courses |
| Admin | `GET /api/admin/overview` | Dashboard KPIs, 14-day chart, top pages/IPs/countries |
| Admin | `GET/DELETE /api/admin/traffic`, `/ips`, `/export` | Traffic & visitor IP logs + CSV export |
| Admin | `GET/POST/PUT/DELETE /api/admin/users` | Manage admin & uploader accounts |
| Admin | `GET/PUT /api/admin/settings` | Configure IP logging, retention, geo lookup, banner & maintenance mode |

---

## Contributing Study Materials

Have A/L Technology past papers, model papers, notes, or teachers' guides to share with students? Send them to our official email:

- **Official Email:** [contact@techpath.site](mailto:contact@techpath.site)

---

## Deployment Notes

- Deploy to any Node.js host (Render, Railway, Fly.io, VPS) with `MONGODB_URI`, `JWT_SECRET`, `SITE_URL=https://techpath.site`, `NODE_ENV=production`, and `TRUST_PROXY=true`.
- Keep `TRUST_PROXY=true` behind Cloudflare, Render, Railway, or Nginx so visitor IPs reflect the real client IP.
- Keep `.env` out of Git (ignored via `.gitignore`).

---

## Acknowledgements

Special thanks to the **Faculty of Technology, University of Ruhuna**, and the organizers of the **BAWA fundraising initiative** for providing the inspiration and opportunity to develop this project.

Special thanks to:

- **The Faculty of Technology, University of Ruhuna**, for providing the inspiration and opportunity to develop this project through the BAWA Fundraising Initiative.
- **The Brothers and Sisters in Uni ❤️** who shared educational materials and supported the resource collection process.
- **All individuals who contributed** by finding, organizing, verifying, and sharing past papers, textbooks, teachers' guides, model papers, and other learning resources included in this platform.
- **Everyone who provided feedback, suggestions, and encouragement** throughout the development of the project.

Their contributions have helped make TechPath a valuable educational resource for Sri Lankan G.C.E. Advanced Level (A/L) Technology students.

---

## Author & License

- **Developed by:** [@mantexz](https://github.com/mantexz)
- **License:** [MIT License](LICENSE)
