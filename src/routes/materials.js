const express = require("express");
const { Resource } = require("../models/Resource");
const Subject = require("../models/Subject");
const ResourceType = require("../models/ResourceType");
const Medium = require("../models/Medium");
const { requireAuth } = require("../middleware/auth");
const { isValidDriveUrl, isValidObjectId, escapeRegex } = require("../utils/validate");

const router = express.Router();

async function getAllowedCatalog() {
  const [subjects, types, mediums] = await Promise.all([
    Subject.distinct("name"),
    ResourceType.distinct("name"),
    Medium.distinct("name")
  ]);
  return { subjects, types, mediums };
}

// All routes here require an authenticated user (admin or uploader)
router.use(requireAuth);

router.get("/stats", async (req, res, next) => {
  try {
    const [totalResources, myUploads, totalClicksAgg, recentMine] = await Promise.all([
      Resource.countDocuments(),
      Resource.countDocuments({ createdBy: req.user._id }),
      Resource.aggregate([{ $group: { _id: null, clicks: { $sum: "$clickCount" } } }]),
      Resource.find({ createdBy: req.user._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .select("title subject type year medium clickCount createdAt")
        .lean()
    ]);

    return res.json({
      totalResources,
      myUploads,
      totalClicks: totalClicksAgg[0]?.clicks || 0,
      recentMine
    });
  } catch (err) {
    return next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const { q = "", subject = "", type = "", medium = "", mine = "", page = "1", limit = "25" } = req.query;

    const filter = {};
    if (subject && subject !== "All") filter.subject = String(subject);
    if (type && type !== "All") filter.type = String(type);
    if (medium && medium !== "All") filter.medium = String(medium);
    if (mine === "1" || mine === "true") filter.createdBy = req.user._id;

    const search = String(q || "").trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ title: rx }, { subject: rx }, { type: rx }, { driveUrl: rx }];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const skip = (pageNum - 1) * limitNum;

    const [items, total] = await Promise.all([
      Resource.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .populate("createdBy", "name email role")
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

router.post("/", async (req, res, next) => {
  try {
    const title = String(req.body?.title || "").trim();
    const type = String(req.body?.type || "").trim();
    const subject = String(req.body?.subject || "").trim();
    const medium = String(req.body?.medium || "Sinhala").trim();
    const driveUrl = String(req.body?.driveUrl || "")
      .trim()
      .replace(/drive\.google\.com\/drive\/u\/\d+\//i, "drive.google.com/drive/");
    const description = String(req.body?.description || "").trim();
    const rawYear = req.body?.year;
    const year = rawYear === "" || rawYear === null || rawYear === undefined ? null : Number(rawYear);
    const isPublished = req.body?.isPublished === undefined ? true : Boolean(req.body.isPublished);

    const catalog = await getAllowedCatalog();
    if (!title) return res.status(400).json({ error: "Title is required." });
    if (!catalog.types.includes(type)) return res.status(400).json({ error: "Invalid resource type." });
    if (!catalog.subjects.includes(subject)) return res.status(400).json({ error: "Invalid subject." });
    if (!catalog.mediums.includes(medium)) return res.status(400).json({ error: "Invalid medium." });
    if (!isValidDriveUrl(driveUrl)) {
      return res.status(400).json({ error: "Please provide a valid https:// Google Drive or Google Docs URL." });
    }
    if (year !== null && (!Number.isInteger(year) || year < 1990 || year > 2100)) {
      return res.status(400).json({ error: "Year must be between 1990 and 2100." });
    }

    const doc = await Resource.create({
      title,
      type,
      subject,
      year,
      medium,
      driveUrl,
      description,
      isPublished,
      createdBy: req.user._id,
      updatedBy: req.user._id
    });

    const populated = await Resource.findById(doc._id).populate("createdBy", "name email role").lean();
    return res.status(201).json({ item: populated });
  } catch (err) {
    return next(err);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid resource ID." });
    }
    const existing = await Resource.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Resource not found." });

    const isOwner = existing.createdBy && String(existing.createdBy) === String(req.user._id);
    if (req.user.role !== "admin" && !isOwner) {
      return res.status(403).json({ error: "You can only edit study materials that you uploaded." });
    }

    if (req.body.title !== undefined) {
      const title = String(req.body.title).trim();
      if (!title) return res.status(400).json({ error: "Title cannot be empty." });
      existing.title = title;
    }
    const catalog = await getAllowedCatalog();
    if (req.body.type !== undefined) {
      if (!catalog.types.includes(req.body.type)) {
        return res.status(400).json({ error: "Invalid resource type." });
      }
      existing.type = req.body.type;
    }
    if (req.body.subject !== undefined) {
      if (!catalog.subjects.includes(req.body.subject)) {
        return res.status(400).json({ error: "Invalid subject." });
      }
      existing.subject = req.body.subject;
    }
    if (req.body.medium !== undefined) {
      if (!catalog.mediums.includes(req.body.medium)) {
        return res.status(400).json({ error: "Invalid medium." });
      }
      existing.medium = req.body.medium;
    }
    if (req.body.year !== undefined) {
      const y = req.body.year === "" || req.body.year === null ? null : Number(req.body.year);
      if (y !== null && (!Number.isInteger(y) || y < 1990 || y > 2100)) {
        return res.status(400).json({ error: "Year must be between 1990 and 2100." });
      }
      existing.year = y;
    }
    if (req.body.driveUrl !== undefined) {
      const url = String(req.body.driveUrl)
        .trim()
        .replace(/drive\.google\.com\/drive\/u\/\d+\//i, "drive.google.com/drive/");
      if (!isValidDriveUrl(url)) {
        return res.status(400).json({ error: "Please provide a valid https:// Google Drive or Google Docs URL." });
      }
      existing.driveUrl = url;
    }
    if (req.body.description !== undefined) {
      existing.description = String(req.body.description).trim();
    }
    if (req.body.isPublished !== undefined && req.user.role === "admin") {
      existing.isPublished = Boolean(req.body.isPublished);
    }

    existing.updatedBy = req.user._id;
    await existing.save();

    const populated = await Resource.findById(existing._id).populate("createdBy", "name email role").lean();
    return res.json({ item: populated });
  } catch (err) {
    return next(err);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid resource ID." });
    }
    const existing = await Resource.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Resource not found." });

    const isOwner = existing.createdBy && String(existing.createdBy) === String(req.user._id);
    if (req.user.role !== "admin" && !isOwner) {
      return res.status(403).json({ error: "You can only delete study materials that you uploaded." });
    }

    await existing.deleteOne();
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
