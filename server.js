require("dotenv").config();
const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");

const { connectDB } = require("./src/config/db");
const { attachUserIfPresent } = require("./src/middleware/auth");
const { maintenanceMiddleware } = require("./src/middleware/maintenance");
const { trafficLoggerMiddleware } = require("./src/middleware/trafficLogger");
const { errorHandler } = require("./src/middleware/errorHandler");

const authRoutes = require("./src/routes/auth");
const publicRoutes = require("./src/routes/public");
const materialsRoutes = require("./src/routes/materials");
const universitiesManageRoutes = require("./src/routes/universities");
const adminRoutes = require("./src/routes/admin");
const {
  renderHomePage,
  renderResourcesPage,
  renderSubjectPage,
  renderResourceDetailPage,
  renderUniversityPage,
  generateSitemapXml,
  generateRobotsTxt
} = require("./src/utils/seo");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Respect reverse proxy headers (Cloudflare / Render / Railway / Nginx) for real visitor IPs
if (process.env.TRUST_PROXY === "true" || process.env.TRUST_PROXY === "1") {
  app.set("trust proxy", 1);
}

// Security headers (relaxed CSP for Google Fonts, Google Analytics, Font Awesome CDN & Wikimedia SVG)
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        "default-src": ["'self'"],
        "script-src": ["'self'", "'unsafe-inline'", "https://www.googletagmanager.com", "https://www.google-analytics.com"],
        "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
        "font-src": ["'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com", "data:"],
        "img-src": ["'self'", "data:", "https:", "http:"],
        "connect-src": ["'self'", "https://www.google-analytics.com", "https://analytics.google.com", "https://region1.google-analytics.com"],
        "object-src": ["'none'"]
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

if (process.env.CORS_ORIGIN) {
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN.split(",").map((s) => s.trim()),
      credentials: true
    })
  );
}

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use(cookieParser());
app.use(attachUserIfPresent);

// Global API rate limit
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please slow down." }
});

// Maintenance mode guard (allows admins, /admin, /403, /maintenance, auth & static assets)
app.use(maintenanceMiddleware);

// Traffic logger (non-blocking, skips static assets & /api & /admin)
app.use(trafficLoggerMiddleware);

// API Routes
app.use("/api", (_req, res, next) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return next();
});
app.get("/api/health", (_req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));
app.use("/api", apiLimiter);
app.use("/api/auth", authRoutes);
app.use("/api", publicRoutes);
app.use("/api/materials", materialsRoutes);
app.use("/api/manage/universities", universitiesManageRoutes);
app.use("/api/admin", adminRoutes);

const publicDir = path.join(__dirname, "public");

// Dynamic SEO endpoints (before static file middleware)
app.get("/robots.txt", (_req, res) => {
  res.type("text/plain; charset=utf-8").send(generateRobotsTxt());
});

app.get("/sitemap.xml", async (_req, res, next) => {
  try {
    const xml = await generateSitemapXml();
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.type("application/xml; charset=utf-8").send(xml);
  } catch (err) {
    return next(err);
  }
});

// Helper to preserve query strings on 301 redirects from legacy .html URLs
function redirectClean(target) {
  return (req, res) => {
    const qIdx = req.originalUrl.indexOf("?");
    const qs = qIdx >= 0 ? req.originalUrl.slice(qIdx) : "";
    return res.redirect(301, target + qs);
  };
}

// 301 Redirect legacy .html URLs to clean URLs (preserves SEO & bookmarks)
app.get("/index.html", redirectClean("/"));
app.get("/resources.html", redirectClean("/resources"));
app.get("/subject.html", redirectClean("/subjects"));
app.get("/university.html", redirectClean("/universities"));
app.get("/admin.html", redirectClean("/admin"));
app.get("/403.html", redirectClean("/403"));
app.get("/404.html", redirectClean("/404"));
app.get("/maintenance.html", redirectClean("/maintenance"));

// Clean page routes (with server-injected SEO meta, Open Graph, Twitter Cards & JSON-LD)
app.get("/", async (_req, res, next) => {
  try {
    const html = await renderHomePage();
    return res.type("html").send(html);
  } catch (err) {
    return next(err);
  }
});

app.get(["/resources", "/resources/"], async (req, res, next) => {
  try {
    const html = await renderResourcesPage(req.query);
    return res.type("html").send(html);
  } catch (err) {
    return next(err);
  }
});

app.get("/resources/:id", async (req, res, next) => {
  try {
    const result = await renderResourceDetailPage(req.params.id);
    if (result.notFound) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      return res.status(404).sendFile(path.join(publicDir, "404.html"));
    }
    return res.type("html").send(result.html);
  } catch (err) {
    return next(err);
  }
});

app.get(["/subjects", "/subjects/", "/subjects/:slug"], async (req, res, next) => {
  try {
    const result = await renderSubjectPage(req.params.slug || "");
    if (result.notFound) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      return res.status(404).sendFile(path.join(publicDir, "404.html"));
    }
    return res.type("html").send(result.html);
  } catch (err) {
    return next(err);
  }
});

app.get(["/universities", "/universities/", "/universities/:code"], async (req, res, next) => {
  try {
    const result = await renderUniversityPage(req.params.code || "");
    if (result.notFound) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      return res.status(404).sendFile(path.join(publicDir, "404.html"));
    }
    return res.type("html").send(result.html);
  } catch (err) {
    return next(err);
  }
});

app.get(["/admin", "/admin/"], (_req, res) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return res.sendFile(path.join(publicDir, "admin.html"));
});
app.get(["/403", "/403/"], (_req, res) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return res.status(403).sendFile(path.join(publicDir, "403.html"));
});
app.get(["/404", "/404/"], (_req, res) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return res.status(404).sendFile(path.join(publicDir, "404.html"));
});
app.get(["/maintenance", "/maintenance/"], (_req, res) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return res.status(503).sendFile(path.join(publicDir, "maintenance.html"));
});

// Serve static assets (CSS, JS, images) strictly from public/
app.use(express.static(publicDir, { index: false }));

// API 404 handler
app.use("/api/*", (_req, res) => {
  return res.status(404).json({ error: "API endpoint not found." });
});

// Branded 404 page for unknown web routes
app.use((req, res) => {
  if (req.method === "GET") {
    return res.status(404).sendFile(path.join(publicDir, "404.html"));
  }
  return res.status(404).json({ error: "Route not found." });
});

// Centralized error handler
app.use(errorHandler);

async function start() {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`TechPath server running at http://localhost:${PORT}`);
      console.log(`Admin Panel available at http://localhost:${PORT}/admin`);
    });
  } catch (err) {
    console.error("Failed to start server:", err.message);
    process.exit(1);
  }
}

start();
