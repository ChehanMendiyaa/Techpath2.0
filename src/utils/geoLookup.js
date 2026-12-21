// Lightweight in-memory geo cache + private IP detection
const geoCache = new Map();
const MAX_CACHE_SIZE = 5000;

function normalizeIp(rawIp) {
  if (!rawIp) return "unknown";
  let ip = String(rawIp).trim();
  // Take first IP if comma-separated X-Forwarded-For value slips through
  if (ip.includes(",")) {
    ip = ip.split(",")[0].trim();
  }
  // Convert IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  if (ip === "::1") return "127.0.0.1";
  return ip;
}

function getClientIp(req) {
  // Cloudflare header if present
  const cfIp = req.headers["cf-connecting-ip"];
  if (cfIp) return normalizeIp(cfIp);

  // Express req.ip (respects app.set('trust proxy', ...))
  if (req.ip) return normalizeIp(req.ip);

  return normalizeIp(req.socket?.remoteAddress || "unknown");
}

function isPrivateIp(ip) {
  if (!ip || ip === "unknown" || ip === "localhost") return true;
  if (ip === "127.0.0.1" || ip === "::1") return true;
  if (/^(10\.|192\.168\.|169\.254\.)/.test(ip)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  if (/^(fc|fd|fe80)/i.test(ip)) return true;
  return false;
}

async function lookupGeo(ip, headers = {}, allowExternal = false) {
  // Prefer reverse-proxy geo headers if already provided (zero latency, no external request)
  const headerCountry = headers["cf-ipcountry"] || headers["x-vercel-ip-country"] || "";
  const headerCity = headers["cf-ipcity"] || headers["x-vercel-ip-city"] || "";
  const headerRegion = headers["cf-region"] || headers["x-vercel-ip-country-region"] || "";

  if (headerCountry && headerCountry !== "XX" && headerCountry !== "T1") {
    return {
      country: decodeURIComponent(String(headerCountry)),
      region: headerRegion ? decodeURIComponent(String(headerRegion)) : "",
      city: headerCity ? decodeURIComponent(String(headerCity)) : "",
      isp: ""
    };
  }

  if (isPrivateIp(ip)) {
    return { country: "Local", region: "", city: "", isp: "" };
  }

  if (!allowExternal) {
    return { country: "", region: "", city: "", isp: "" };
  }

  if (geoCache.has(ip)) {
    return geoCache.get(ip);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,regionName,city,isp`,
      { signal: controller.signal }
    );
    clearTimeout(timer);

    if (!res.ok) return { country: "", region: "", city: "", isp: "" };
    const data = await res.json();
    if (data.status !== "success") return { country: "", region: "", city: "", isp: "" };

    const result = {
      country: data.country || "",
      region: data.regionName || "",
      city: data.city || "",
      isp: data.isp || ""
    };

    if (geoCache.size >= MAX_CACHE_SIZE) {
      const firstKey = geoCache.keys().next().value;
      geoCache.delete(firstKey);
    }
    geoCache.set(ip, result);
    return result;
  } catch {
    return { country: "", region: "", city: "", isp: "" };
  }
}

module.exports = { normalizeIp, getClientIp, isPrivateIp, lookupGeo };
