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
app.get("/api/health", (_req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));
app.use("/api", apiLimiter);
app.use("/api/auth", authRoutes);
app.use("/api", publicRoutes);
app.use("/api/materials", materialsRoutes);
app.use("/api/manage/universities", universitiesManageRoutes);
app.use("/api/admin", adminRoutes);

const publicDir = path.join(__dirname, "public");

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

// Clean page routes
app.get("/", (_req, res) => res.sendFile(path.join(publicDir, "index.html")));
app.get(["/resources", "/resources/"], (_req, res) => res.sendFile(path.join(publicDir, "resources.html")));
app.get(["/subjects", "/subjects/", "/subjects/:slug"], (_req, res) =>
  res.sendFile(path.join(publicDir, "subject.html"))
);
app.get(["/universities", "/universities/", "/universities/:code"], (_req, res) =>
  res.sendFile(path.join(publicDir, "university.html"))
);
app.get(["/admin", "/admin/"], (_req, res) => res.sendFile(path.join(publicDir, "admin.html")));
app.get(["/403", "/403/"], (_req, res) => res.status(403).sendFile(path.join(publicDir, "403.html")));
app.get(["/404", "/404/"], (_req, res) => res.status(404).sendFile(path.join(publicDir, "404.html")));
app.get(["/maintenance", "/maintenance/"], (_req, res) =>
  res.status(503).sendFile(path.join(publicDir, "maintenance.html"))
);

// Serve static assets (CSS, JS, images, robots.txt, sitemap.xml) strictly from public/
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
