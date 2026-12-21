const express = require("express");
const { Resource } = require("../models/Resource");
const University = require("../models/University");
const Subject = require("../models/Subject");
const ResourceType = require("../models/ResourceType");
const Medium = require("../models/Medium");
const { logTrafficEvent } = require("../middleware/trafficLogger");
const { getCachedSettings } = require("../utils/settingsCache");
const { escapeRegex, isValidObjectId } = require("../utils/validate");

const router = express.Router();

// Metadata & global counts (100% loaded from MongoDB)
router.get("/meta", async (_req, res, next) => {
  try {
    const [
      totalResources,
      totalUniversities,
      subjectDocs,
      typeDocs,
      mediumDocs,
      activeMediums,
      years,
      subjectCounts
    ] = await Promise.all([
      Resource.countDocuments({ isPublished: true }),
      University.countDocuments({ isPublished: true }),
      Subject.find({ isPublished: true }).sort({ order: 1, name: 1 }).lean(),
      ResourceType.find({ isActive: true }).sort({ order: 1, name: 1 }).lean(),
      Medium.find({ isActive: true }).sort({ order: 1, name: 1 }).lean(),
      Resource.distinct("medium", { isPublished: true }),
      Resource.distinct("year", { isPublished: true, year: { $ne: null } }),
      Resource.aggregate([
        { $match: { isPublished: true } },
        { $group: { _id: "$subject", count: { $sum: 1 } } }
      ])
    ]);

    const sortedYears = years.filter(Boolean).sort((a, b) => a - b);
    return res.json({
      subjects: subjectDocs.map((s) => ({
        name: s.name,
        code: s.code,
        slug: s.slug,
        displayLines: s.displayLines,
        icon: s.icon,
        colorClass: s.colorClass,
        description: s.description
      })),
      types: typeDocs.map((t) => ({
        name: t.name,
        label: t.label,
        cssClass: t.cssClass
      })),
      mediums: mediumDocs.map((m) => m.name),
      activeMediums: activeMediums.sort(),
      minYear: sortedYears[0] || null,
      maxYear: sortedYears[sortedYears.length - 1] || null,
      totalResources,
      totalUniversities,
      subjectCounts: Object.fromEntries(subjectCounts.map((s) => [s._id, s.count]))
    });
  } catch (err) {
    return next(err);
  }
});

// Public site settings (banner + privacy notice)
router.get("/settings/public", async (_req, res, next) => {
  try {
    const s = await getCachedSettings();
    return res.json({
      ipLoggingEnabled: Boolean(s.ipLoggingEnabled),
      privacyNoticeEnabled: Boolean(s.privacyNoticeEnabled),
      privacyNoticeText: s.privacyNoticeText,
      notificationEnabled: Boolean(s.notificationEnabled),
      notificationText: s.notificationText,
      notificationLinkText: s.notificationLinkText,
      notificationUrl: s.notificationUrl,
      telegramUrl: s.telegramUrl,
      maintenanceEnabled: Boolean(s.maintenanceEnabled),
      maintenanceTitle: s.maintenanceTitle,
      maintenanceMessage: s.maintenanceMessage,
      maintenanceEta: s.maintenanceEta || "",
      heroEyebrow: s.heroEyebrow,
      heroSubtitle: s.heroSubtitle,
      tickerItems: s.tickerItems || [],
      studySteps: s.studySteps || [],
      quotePrefix: s.quotePrefix,
      quoteHighlight: s.quoteHighlight,
      footerTagline: s.footerTagline,
      footerCredit: s.footerCredit,
      showUniversityCard: s.showUniversityCard !== false
    });
  } catch (err) {
    return next(err);
  }
});

// Dynamic resources listing with search, filter, sort & pagination
router.get("/resources", async (req, res, next) => {
  try {
    const {
      q = "",
      subject = "",
      type = "",
      medium = "",
      year = "",
      sort = "newest",
      page = "1",
      limit = "50"
    } = req.query;

    const filter = { isPublished: true };
    if (subject && subject !== "All") filter.subject = String(subject);
    if (type && type !== "All") filter.type = String(type);
    if (medium && medium !== "All") filter.medium = String(medium);
    if (year && year !== "All" && Number.isFinite(Number(year))) {
      filter.year = Number(year);
    }

    const search = String(q || "").trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      const yearNum = /^\d{4}$/.test(search) ? Number(search) : null;
      filter.$or = [
        { title: rx },
        { subject: rx },
        { type: rx },
        { medium: rx },
        { description: rx },
        ...(yearNum ? [{ year: yearNum }] : [])
      ];
    }

    let sortObj = { year: -1, createdAt: -1 };
    if (sort === "oldest") sortObj = { year: 1, createdAt: 1 };
    else if (sort === "title") sortObj = { title: 1 };
    else if (sort === "popular") sortObj = { clickCount: -1, year: -1 };
    else if (sort === "recent") sortObj = { createdAt: -1 };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [items, total] = await Promise.all([
      Resource.find(filter)
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum)
        .select("title type subject year medium driveUrl description clickCount createdAt")
        .lean(),
      Resource.countDocuments(filter)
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

// Redirect endpoint that counts clicks & logs visitor IP
router.get("/resources/:id/open", async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).send("Invalid resource ID.");
    }
    const resource = await Resource.findOneAndUpdate(
      { _id: req.params.id, isPublished: true },
      { $inc: { clickCount: 1 } },
      { new: true }
    ).lean();

    if (!resource) {
      return res.status(404).send("Resource not found.");
    }

    setImmediate(() => {
      logTrafficEvent({
        req,
        statusCode: 302,
        eventType: "resource_click",
        resourceId: resource._id,
        resourceTitle: resource.title
      });
    });

    return res.redirect(302, resource.driveUrl);
  } catch (err) {
    return next(err);
  }
});

// Universities list
router.get("/universities", async (_req, res, next) => {
  try {
    const items = await University.find({ isPublished: true })
      .sort({ order: 1, name: 1 })
      .select("code name shortName websiteUrl intro logo colorClass courses order")
      .lean();

    return res.json({
      items,
      total: items.length,
      totalCourses: items.reduce((acc, u) => acc + (u.courses?.length || 0), 0)
    });
  } catch (err) {
    return next(err);
  }
});

// Single university by code (e.g. UOR) or _id
router.get("/universities/:code", async (req, res, next) => {
  try {
    const raw = String(req.params.code || "").trim();
    const query = isValidObjectId(raw)
      ? { _id: raw, isPublished: true }
      : { code: raw.toUpperCase(), isPublished: true };

    const item = await University.findOne(query)
      .select("code name shortName websiteUrl intro logo colorClass courses order")
      .lean();

    if (!item) {
      return res.status(404).json({ error: "University not found." });
    }
    return res.json({ item });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
