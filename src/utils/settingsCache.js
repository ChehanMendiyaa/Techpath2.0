const Setting = require("../models/Setting");

let cachedSettings = null;
let lastLoadedAt = 0;
const TTL_MS = 15 * 1000;

async function getCachedSettings(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedSettings && now - lastLoadedAt < TTL_MS) {
    return cachedSettings;
  }
  cachedSettings = await Setting.getSiteSettings();
  lastLoadedAt = now;
  return cachedSettings;
}

function invalidateSettingsCache() {
  cachedSettings = null;
  lastLoadedAt = 0;
}

module.exports = { getCachedSettings, invalidateSettingsCache };
