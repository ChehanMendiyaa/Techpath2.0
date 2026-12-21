const express = require("express");
const University = require("../models/University");
const { requireAuth } = require("../middleware/auth");
const { isValidObjectId, isValidHttpUrl, isValidDriveUrl } = require("../utils/validate");

const router = express.Router();

// Accessible to both Admin and Uploader roles
router.use(requireAuth);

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

router.get("/", async (_req, res, next) => {
  try {
    const items = await University.find().sort({ order: 1, name: 1 }).lean();
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
});

router.post("/", async (req, res, next) => {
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

router.put("/:id", async (req, res, next) => {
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

router.delete("/:id", async (req, res, next) => {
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

module.exports = router;
