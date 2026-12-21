const TrafficLog = require("../models/TrafficLog");
const { getClientIp, lookupGeo } = require("../utils/geoLookup");
const { parseUserAgent } = require("../utils/parseUserAgent");
const { getCachedSettings } = require("../utils/settingsCache");

const IGNORED_PREFIXES = ["/api/", "/admin.html", "/admin/", "/favicon.ico", "/robots.txt", "/sitemap.xml"];
const ASSET_EXT_RE = /\.(css|js|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|eot|map|json)$/i;

function computeExpiresAt(retentionDays) {
  const days = Number(retentionDays);
  if (!Number.isFinite(days) || days <= 0) return null; // 0 = keep forever
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function logTrafficEvent({
  req,
  statusCode = 200,
  eventType = "pageview",
  resourceId = null,
  resourceTitle = "",
  responseTimeMs = 0
}) {
  try {
    const settings = await getCachedSettings();
    if (!settings.ipLoggingEnabled) return;

    const ip = getClientIp(req);
    const userAgent = String(req.headers["user-agent"] || "").slice(0, 500);
    const referrer = String(req.headers.referer || req.headers.referrer || "").slice(0, 500);
    const { browser, os, device } = parseUserAgent(userAgent);
    const geo = await lookupGeo(ip, req.headers, Boolean(settings.geoLookupEnabled));

    const queryIndex = req.originalUrl.indexOf("?");
    const query = queryIndex >= 0 ? req.originalUrl.slice(queryIndex + 1, queryIndex + 300) : "";

    await TrafficLog.create({
      ip,
      method: req.method,
      path: req.path.slice(0, 250),
      query,
      statusCode,
      referrer,
      userAgent,
      browser,
      os,
      device,
      country: geo.country,
      region: geo.region,
      city: geo.city,
      isp: geo.isp,
      eventType,
      resourceId,
      resourceTitle,
      userId: req.user ? req.user._id : null,
      responseTimeMs,
      expiresAt: computeExpiresAt(settings.ipRetentionDays)
    });
  } catch (err) {
    console.error("Traffic logging error:", err.message);
  }
}

function trafficLoggerMiddleware(req, res, next) {
  if (req.method !== "GET") return next();

  const p = req.path || "/";
  if (ASSET_EXT_RE.test(p)) return next();
  if (IGNORED_PREFIXES.some((prefix) => p.startsWith(prefix))) return next();

  const start = Date.now();
  res.on("finish", () => {
    // Log successful HTML page views and redirects (skip 404 probes for random assets if any)
    if (res.statusCode < 400 || p === "/" || p.endsWith(".html")) {
      const responseTimeMs = Date.now() - start;
      setImmediate(() => {
        logTrafficEvent({
          req,
          statusCode: res.statusCode,
          eventType: "pageview",
          responseTimeMs
        });
      });
    }
  });

  return next();
}

module.exports = { trafficLoggerMiddleware, logTrafficEvent };
