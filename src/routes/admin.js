const express = require("express");
const User = require("../models/User");
const { Resource } = require("../models/Resource");
const University = require("../models/University");
const TrafficLog = require("../models/TrafficLog");
const Setting = require("../models/Setting");
const { requireAuth, requireAdmin } = require("../middleware/auth");
const { invalidateSettingsCache } = require("../utils/settingsCache");
const {
  isValidEmail,
  isValidObjectId,
  isValidHttpUrl,
  isValidDriveUrl,
  escapeRegex,
  csvCell
} = require("../utils/validate");

const router = express.Router();

// Every route here requires Admin role
router.use(requireAuth, requireAdmin);

// ==================== OVERVIEW DASHBOARD ====================
router.get("/overview", async (_req, res, next) => {
  try {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const last14d = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const last30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalResources,
      publishedResources,
      clicksAgg,
      totalUniversities,
      uniCoursesAgg,
      totalUsers,
      viewsToday,
      views7d,
      views30d,
      uniqueIpsToday,
      uniqueIps7d,
      uniqueIps30d,
      dailySeries,
      topPages,
      topResources,
      deviceBreakdown,
      browserBreakdown,
      topCountries,
      topIps
    ] = await Promise.all([
      Resource.countDocuments(),
      Resource.countDocuments({ isPublished: true }),
      Resource.aggregate([{ $group: { _id: null, total: { $sum: "$clickCount" } } }]),
      University.countDocuments(),
      University.aggregate([{ $group: { _id: null, total: { $sum: { $size: "$courses" } } } }]),
      User.countDocuments(),
      TrafficLog.countDocuments({ eventType: "pageview", createdAt: { $gte: startOfToday } }),
      TrafficLog.countDocuments({ eventType: "pageview", createdAt: { $gte: last7d } }),
      TrafficLog.countDocuments({ eventType: "pageview", createdAt: { $gte: last30d } }),
      TrafficLog.distinct("ip", { createdAt: { $gte: startOfToday } }),
      TrafficLog.distinct("ip", { createdAt: { $gte: last7d } }),
      TrafficLog.distinct("ip", { createdAt: { $gte: last30d } }),
      TrafficLog.aggregate([
        { $match: { eventType: "pageview", createdAt: { $gte: last14d } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            views: { $sum: 1 },
            ips: { $addToSet: "$ip" }
          }
        },
        { $project: { _id: 0, date: "$_id", views: 1, uniqueVisitors: { $size: "$ips" } } },
        { $sort: { date: 1 } }
      ]),
      TrafficLog.aggregate([
        { $match: { eventType: "pageview", createdAt: { $gte: last30d } } },
        { $group: { _id: "$path", count: { $sum: 1 }, ips: { $addToSet: "$ip" } } },
        { $project: { _id: 0, path: "$_id", views: "$count", uniqueVisitors: { $size: "$ips" } } },
        { $sort: { views: -1 } },
        { $limit: 8 }
      ]),
      Resource.find({ isPublished: true })
        .sort({ clickCount: -1, updatedAt: -1 })
        .limit(8)
        .select("title subject type year medium clickCount")
        .lean(),
      TrafficLog.aggregate([
        { $match: { createdAt: { $gte: last30d } } },
        { $group: { _id: "$device", count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      TrafficLog.aggregate([
        { $match: { createdAt: { $gte: last30d } } },
        { $group: { _id: "$browser", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 6 }
      ]),
      TrafficLog.aggregate([
        { $match: { createdAt: { $gte: last30d }, country: { $nin: ["", null] } } },
        { $group: { _id: "$country", count: { $sum: 1 }, ips: { $addToSet: "$ip" } } },
        { $project: { _id: 0, country: "$_id", hits: "$count", uniqueIps: { $size: "$ips" } } },
        { $sort: { hits: -1 } },
        { $limit: 8 }
      ]),
      TrafficLog.aggregate([
        { $match: { createdAt: { $gte: last30d } } },
        {
          $group: {
            _id: "$ip",
            hits: { $sum: 1 },
            lastSeen: { $max: "$createdAt" },
            device: { $last: "$device" },
            country: { $last: "$country" },
            city: { $last: "$city" }
          }
        },
        { $sort: { hits: -1 } },
        { $limit: 10 }
      ])
    ]);

    return res.json({
      totals: {
        resources: totalResources,
        publishedResources,
        resourceClicks: clicksAgg[0]?.total || 0,
        universities: totalUniversities,
        courses: uniCoursesAgg[0]?.total || 0,
        users: totalUsers
      },
      traffic: {
        viewsToday,
        views7d,
        views30d,
        uniqueIpsToday: uniqueIpsToday.length,
        uniqueIps7d: uniqueIps7d.length,
        uniqueIps30d: uniqueIps30d.length,
        dailySeries,
        topPages,
        deviceBreakdown: deviceBreakdown.map((d) => ({ label: d._id || "Unknown", count: d.count })),
        browserBreakdown: browserBreakdown.map((b) => ({ label: b._id || "Unknown", count: b.count })),
        topCountries,
        topIps: topIps.map((t) => ({
          ip: t._id,
          hits: t.hits,
          lastSeen: t.lastSeen,
          device: t.device,
          country: t.country,
          city: t.city
        }))
      },
      topResources
    });
  } catch (err) {
    return next(err);
  }
});

// ==================== TRAFFIC & VISITOR IPS ====================
router.get("/traffic", async (req, res, next) => {
  try {
    const {
      ip = "",
      path = "",
      eventType = "",
      device = "",
      country = "",
      excludeBots = "false",
      from = "",
      to = "",
      page = "1",
      limit = "40"
    } = req.query;

    const filter = {};
    if (ip) filter.ip = new RegExp(escapeRegex(String(ip).trim()), "i");
    if (path) filter.path = new RegExp(escapeRegex(String(path).trim()), "i");
    if (eventType && eventType !== "all") filter.eventType = String(eventType);
    if (device && device !== "all") filter.device = String(device);
    if (country) filter.country = new RegExp(escapeRegex(String(country).trim()), "i");
    if (excludeBots === "true" && !filter.device) filter.device = { $ne: "Bot" };
    if (from || to) {
      filter.createdAt = {};
      if (from) {
        const d = new Date(String(from));
        if (!isNaN(d)) filter.createdAt.$gte = d;
      }
      if (to) {
        const d = new Date(String(to));
        if (!isNaN(d)) {
          d.setHours(23, 59, 59, 999);
          filter.createdAt.$lte = d;
        }
      }
      if (Object.keys(filter.createdAt).length === 0) delete filter.createdAt;
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 40));
    const skip = (pageNum - 1) * limitNum;

    const [items, total] = await Promise.all([
      TrafficLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limitNum).lean(),
      TrafficLog.countDocuments(filter)
    ]);

    return res.json({
      items,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum))
    });
  } catch (err) {
    return next(err);
  }
});

router.get("/traffic/ips", async (req, res, next) => {
  try {
    const search = String(req.query.q || "").trim();
    const days = Math.min(365, Math.max(1, parseInt(req.query.days, 10) || 30));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const match = { createdAt: { $gte: since } };
    if (search) match.ip = new RegExp(escapeRegex(search), "i");

    const items = await TrafficLog.aggregate([
      { $match: match },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$ip",
          hits: { $sum: 1 },
          pageviews: { $sum: { $cond: [{ $eq: ["$eventType", "pageview"] }, 1, 0] } },
          clicks: { $sum: { $cond: [{ $eq: ["$eventType", "resource_click"] }, 1, 0] } },
          pages: { $addToSet: "$path" },
          firstSeen: { $min: "$createdAt" },
          lastSeen: { $max: "$createdAt" },
          lastBrowser: { $first: "$browser" },
          lastOs: { $first: "$os" },
          lastDevice: { $first: "$device" },
          country: { $first: "$country" },
          city: { $first: "$city" },
          isp: { $first: "$isp" }
        }
      },
      { $sort: { lastSeen: -1 } },
      { $limit: 200 }
    ]);

    return res.json({
      days,
      items: items.map((x) => ({
        ip: x._id,
        hits: x.hits,
        pageviews: x.pageviews,
        clicks: x.clicks,
        uniquePagesCount: x.pages.length,
        samplePages: x.pages.slice(0, 5),
        firstSeen: x.firstSeen,
        lastSeen: x.lastSeen,
        browser: x.lastBrowser,
        os: x.lastOs,
        device: x.lastDevice,
        country: x.country,
        city: x.city,
        isp: x.isp
      }))
    });
  } catch (err) {
    return next(err);
  }
});

router.get("/traffic/export", async (req, res, next) => {
  try {
    const limit = Math.min(10000, Math.max(1, parseInt(req.query.limit, 10) || 2000));
    const logs = await TrafficLog.find().sort({ createdAt: -1 }).limit(limit).lean();

    const header = [
      "Timestamp",
      "IP",
      "Event",
      "Path",
      "Query",
      "Resource",
      "Status",
      "Device",
      "Browser",
      "OS",
      "Country",
      "City",
      "ISP",
      "Referrer"
    ]
      .map(csvCell)
      .join(",");

    const lines = logs.map((l) =>
      [
        l.createdAt ? new Date(l.createdAt).toISOString() : "",
        l.ip,
        l.eventType,
        l.path,
        l.query,
        l.resourceTitle,
        l.statusCode,
        l.device,
        l.browser,
        l.os,
        l.country,
        l.city,
        l.isp,
        l.referrer
      ]
        .map(csvCell)
        .join(",")
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="techpath-traffic-${Date.now()}.csv"`);
    return res.send([header, ...lines].join("\n"));
  } catch (err) {
    return next(err);
  }
});

router.delete("/traffic", async (req, res, next) => {
  try {
    const olderThanDays = req.query.olderThanDays;
    if (olderThanDays !== undefined && olderThanDays !== "all") {
      const days = Math.max(1, parseInt(olderThanDays, 10) || 30);
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const result = await TrafficLog.deleteMany({ createdAt: { $lt: cutoff } });
      return res.json({ deletedCount: result.deletedCount });
    }
    const result = await TrafficLog.deleteMany({});
    return res.json({ deletedCount: result.deletedCount });
  } catch (err) {
    return next(err);
  }
});

// ==================== USER MANAGEMENT ====================
router.get("/users", async (_req, res, next) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    const uploadCounts = await Resource.aggregate([
      { $match: { createdBy: { $ne: null } } },
      { $group: { _id: "$createdBy", count: { $sum: 1 } } }
    ]);
    const countMap = new Map(uploadCounts.map((u) => [String(u._id), u.count]));

    return res.json({
      items: users.map((u) => ({
        ...u.toSafeJSON(),
        uploadCount: countMap.get(String(u._id)) || 0
      }))
    });
  } catch (err) {
    return next(err);
  }
});

router.post("/users", async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").toLowerCase().trim();
    const password = String(req.body?.password || "");
    const role = req.body?.role === "admin" ? "admin" : "uploader";

    if (!name) return res.status(400).json({ error: "Name is required." });
    if (!isValidEmail(email)) return res.status(400).json({ error: "Please enter a valid email address." });
    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters long." });
    }

    const exists = await User.findOne({ email });
    if (exists) return res.status(409).json({ error: "A user with that email already exists." });

    const passwordHash = await User.hashPassword(password);
    const user = await User.create({
      name,
      email,
      passwordHash,
      role,
      isActive: true,
      createdBy: req.user._id
    });

    return res.status(201).json({ item: { ...user.toSafeJSON(), uploadCount: 0 } });
  } catch (err) {
    return next(err);
  }
});

router.put("/users/:id", async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid user ID." });
    }
    const user = await User.findById(req.params.id).select("+passwordHash");
    if (!user) return res.status(404).json({ error: "User not found." });

    const isSelf = String(user._id) === String(req.user._id);

    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (!name) return res.status(400).json({ error: "Name cannot be empty." });
      user.name = name;
    }
    if (req.body.role !== undefined) {
      const newRole = req.body.role === "admin" ? "admin" : "uploader";
      if (isSelf && newRole !== "admin") {
        return res.status(400).json({ error: "You cannot demote your own admin account." });
      }
      user.role = newRole;
    }
    if (req.body.isActive !== undefined) {
      const active = Boolean(req.body.isActive);
      if (isSelf && !active) {
        return res.status(400).json({ error: "You cannot disable your own account." });
      }
      user.isActive = active;
    }
    if (req.body.newPassword) {
      const pw = String(req.body.newPassword);
      if (pw.length < 8) {
        return res.status(400).json({ error: "New password must be at least 8 characters long." });
      }
      user.passwordHash = await User.hashPassword(pw);
    }

    await user.save();
    return res.json({ item: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

router.delete("/users/:id", async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid user ID." });
    }
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ error: "You cannot delete your own account." });
    }
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: "User not found." });

    if (user.role === "admin") {
      const adminCount = await User.countDocuments({ role: "admin" });
      if (adminCount <= 1) {
        return res.status(400).json({ error: "Cannot delete the last remaining admin account." });
      }
    }

    await user.deleteOne();
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// ==================== UNIVERSITIES MANAGEMENT ====================
router.get("/universities", async (_req, res, next) => {
  try {
    const items = await University.find().sort({ order: 1, name: 1 }).lean();
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
});

function sanitizeCourses(courses) {
  if (!Array.isArray(courses)) return [];
  const clean = [];
  for (const c of courses) {
    const name = String(c?.name || "").trim();
    const driveUrl = String(c?.driveUrl || "").trim();
    if (!name || !driveUrl) continue;
    if (!isValidDriveUrl(driveUrl) && !isValidHttpUrl(driveUrl)) {
      throw Object.assign(new Error(`Invalid course URL for "${name}".`), { status: 400 });
    }
    clean.push({ name, driveUrl });
  }
  return clean;
}

router.post("/universities", async (req, res, next) => {
  try {
    const code = String(req.body?.code || req.body?.shortName || "").toUpperCase().trim();
    const name = String(req.body?.name || "").trim();
    const shortName = String(req.body?.shortName || code).toUpperCase().trim();
    const websiteUrl = String(req.body?.websiteUrl || "").trim();
    const intro = String(req.body?.intro || "").trim();
    const logo = String(req.body?.logo || "🎓").trim();
    const colorClass = req.body?.colorClass || "coral";
    const order = Number(req.body?.order) || 0;
    const isPublished = req.body?.isPublished === undefined ? true : Boolean(req.body.isPublished);

    if (!code || !name) return res.status(400).json({ error: "University code and name are required." });
    if (websiteUrl && !isValidHttpUrl(websiteUrl)) {
      return res.status(400).json({ error: "Website URL must be a valid http(s) URL." });
    }

    const courses = sanitizeCourses(req.body?.courses);

    const item = await University.create({
      code,
      name,
      shortName,
      websiteUrl,
      intro,
      logo,
      colorClass,
      courses,
      order,
      isPublished
    });
    return res.status(201).json({ item });
  } catch (err) {
    return next(err);
  }
});

router.put("/universities/:id", async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid university ID." });
    }
    const uni = await University.findById(req.params.id);
    if (!uni) return res.status(404).json({ error: "University not found." });

    if (req.body.code !== undefined) uni.code = String(req.body.code).toUpperCase().trim();
    if (req.body.name !== undefined) uni.name = String(req.body.name).trim();
    if (req.body.shortName !== undefined) uni.shortName = String(req.body.shortName).toUpperCase().trim();
    if (req.body.websiteUrl !== undefined) {
      const w = String(req.body.websiteUrl).trim();
      if (w && !isValidHttpUrl(w)) return res.status(400).json({ error: "Invalid website URL." });
      uni.websiteUrl = w;
    }
    if (req.body.intro !== undefined) uni.intro = String(req.body.intro).trim();
    if (req.body.logo !== undefined) uni.logo = String(req.body.logo).trim() || "🎓";
    if (req.body.colorClass !== undefined) uni.colorClass = req.body.colorClass;
    if (req.body.order !== undefined) uni.order = Number(req.body.order) || 0;
    if (req.body.isPublished !== undefined) uni.isPublished = Boolean(req.body.isPublished);
    if (req.body.courses !== undefined) uni.courses = sanitizeCourses(req.body.courses);

    await uni.save();
    return res.json({ item: uni });
  } catch (err) {
    return next(err);
  }
});

router.delete("/universities/:id", async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid university ID." });
    }
    const deleted = await University.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: "University not found." });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// ==================== SETTINGS ====================
router.get("/settings", async (_req, res, next) => {
  try {
    const settings = await Setting.getSiteSettings();
    return res.json({ settings });
  } catch (err) {
    return next(err);
  }
});

router.put("/settings", async (req, res, next) => {
  try {
    const settings = await Setting.getSiteSettings();

    if (req.body.ipLoggingEnabled !== undefined) settings.ipLoggingEnabled = Boolean(req.body.ipLoggingEnabled);
    if (req.body.ipRetentionDays !== undefined) {
      const days = Math.max(0, Math.min(3650, Number(req.body.ipRetentionDays) || 0));
      settings.ipRetentionDays = days;
    }
    if (req.body.geoLookupEnabled !== undefined) settings.geoLookupEnabled = Boolean(req.body.geoLookupEnabled);
    if (req.body.privacyNoticeEnabled !== undefined) {
      settings.privacyNoticeEnabled = Boolean(req.body.privacyNoticeEnabled);
    }
    if (req.body.privacyNoticeText !== undefined) {
      settings.privacyNoticeText = String(req.body.privacyNoticeText).trim().slice(0, 400);
    }
    if (req.body.notificationEnabled !== undefined) {
      settings.notificationEnabled = Boolean(req.body.notificationEnabled);
    }
    if (req.body.notificationText !== undefined) {
      settings.notificationText = String(req.body.notificationText).trim().slice(0, 250);
    }
    if (req.body.notificationLinkText !== undefined) {
      settings.notificationLinkText = String(req.body.notificationLinkText).trim().slice(0, 50);
    }
    if (req.body.notificationUrl !== undefined) {
      const u = String(req.body.notificationUrl).trim();
      if (u && !isValidHttpUrl(u)) return res.status(400).json({ error: "Invalid notification URL." });
      settings.notificationUrl = u;
    }
    if (req.body.telegramUrl !== undefined) {
      const u = String(req.body.telegramUrl).trim();
      if (u && !isValidHttpUrl(u)) return res.status(400).json({ error: "Invalid Telegram URL." });
      settings.telegramUrl = u;
    }
    if (req.body.maintenanceEnabled !== undefined) {
      settings.maintenanceEnabled = Boolean(req.body.maintenanceEnabled);
    }
    if (req.body.maintenanceTitle !== undefined) {
      settings.maintenanceTitle = String(req.body.maintenanceTitle).trim().slice(0, 120);
    }
    if (req.body.maintenanceMessage !== undefined) {
      settings.maintenanceMessage = String(req.body.maintenanceMessage).trim().slice(0, 500);
    }
    if (req.body.maintenanceEta !== undefined) {
      settings.maintenanceEta = String(req.body.maintenanceEta).trim().slice(0, 100);
    }
    if (req.body.heroEyebrow !== undefined) {
      settings.heroEyebrow = String(req.body.heroEyebrow).trim().slice(0, 140);
    }
    if (req.body.heroSubtitle !== undefined) {
      settings.heroSubtitle = String(req.body.heroSubtitle).trim().slice(0, 300);
    }
    if (req.body.quotePrefix !== undefined) {
      settings.quotePrefix = String(req.body.quotePrefix).trim().slice(0, 100);
    }
    if (req.body.quoteHighlight !== undefined) {
      settings.quoteHighlight = String(req.body.quoteHighlight).trim().slice(0, 100);
    }
    if (req.body.footerTagline !== undefined) {
      settings.footerTagline = String(req.body.footerTagline).trim().slice(0, 200);
    }
    if (req.body.footerCredit !== undefined) {
      settings.footerCredit = String(req.body.footerCredit).trim().slice(0, 120);
    }
    if (req.body.showUniversityCard !== undefined) {
      settings.showUniversityCard = Boolean(req.body.showUniversityCard);
    }
    if (Array.isArray(req.body.tickerItems)) {
      settings.tickerItems = req.body.tickerItems
        .map((x) => String(x || "").trim().slice(0, 50))
        .filter(Boolean);
    }

    await settings.save();
    invalidateSettingsCache();

    return res.json({ settings });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
