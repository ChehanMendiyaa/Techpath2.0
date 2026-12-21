const path = require("path");
const { getCachedSettings } = require("../utils/settingsCache");

const BYPASS_PREFIXES = [
  "/admin",
  "/403",
  "/404",
  "/maintenance",
  "/api/health",
  "/api/auth/",
  "/api/settings/public",
  "/api/admin/",
  "/api/materials",
  "/api/manage/",
  "/robots.txt",
  "/sitemap.xml",
  "/favicon.ico"
];

const ASSET_EXT_RE = /\.(css|js|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|eot|map)$/i;

async function maintenanceMiddleware(req, res, next) {
  try {
    const p = req.path || "/";

    // Always allow static assets, admin panel, auth, error/maintenance pages & management APIs
    if (ASSET_EXT_RE.test(p)) return next();
    if (BYPASS_PREFIXES.some((prefix) => p === prefix || p.startsWith(prefix))) {
      return next();
    }

    const settings = await getCachedSettings();
    if (!settings.maintenanceEnabled) return next();

    // Logged-in admins can still preview/use the public site while maintenance mode is active
    if (req.user && req.user.role === "admin") {
      res.setHeader("X-TechPath-Maintenance", "bypass-admin");
      return next();
    }

    res.setHeader("Retry-After", "3600");

    if (p.startsWith("/api/")) {
      return res.status(503).json({
        error: settings.maintenanceMessage || "TechPath is currently under maintenance. Please try again later.",
        maintenance: true,
        eta: settings.maintenanceEta || ""
      });
    }

    return res.status(503).sendFile(path.join(__dirname, "..", "..", "public", "maintenance.html"));
  } catch (err) {
    return next(err);
  }
}

module.exports = { maintenanceMiddleware };
