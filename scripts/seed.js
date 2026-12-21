require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { connectDB } = require("../src/config/db");
const User = require("../src/models/User");
const { Resource } = require("../src/models/Resource");
const University = require("../src/models/University");
const Setting = require("../src/models/Setting");

function loadLegacyData() {
  const candidates = [
    path.join(__dirname, "legacy-resources.js"),
    path.join(__dirname, "..", "resources.js")
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) {
    throw new Error("Could not find legacy resources.js file to seed from.");
  }
  const code = fs.readFileSync(filePath, "utf8");
  const fn = new Function(code + "\nreturn { resources, universities };");
  return fn();
}

function cleanResource(item) {
  const title = String(item.title || "").trim();
  let year = item.year ? Number(item.year) : null;
  let driveUrl = String(item.driveUrl || "").trim();

  // Fix known year typos found during codebase audit
  const yearMatch = title.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    const titleYear = Number(yearMatch[1]);
    if (
      (title === "SFT 2019 MOE Paper" && year === 2029) ||
      (title === "2021 A/L Agri Paper" && year === 2022) ||
      (title === "2023 Agri Western Province Paper part - 2" && year === 2016) ||
      (title === "2021 Agri MCQ Central Province Paper part - 2" && year === 2016) ||
      (title === "2022 Agri North Central Province Paper part - 2" && year === 2016)
    ) {
      year = titleYear;
    }
  }

  // Normalize account-indexed Google Drive URL (/drive/u/4/folders/... -> /drive/folders/...)
  driveUrl = driveUrl.replace(/drive\.google\.com\/drive\/u\/\d+\//i, "drive.google.com/drive/");

  return {
    title,
    type: String(item.type || "").trim(),
    subject: String(item.subject || "").trim(),
    year,
    medium: String(item.medium || "Sinhala").trim(),
    driveUrl,
    isPublished: true
  };
}

async function seed() {
  await connectDB();

  // 1. Ensure default site settings
  await Setting.getSiteSettings();
  console.log("Site settings verified.");

  // 2. Ensure initial admin account exists
  let admin = await User.findOne({ role: "admin" });
  if (!admin) {
    const adminEmail = (process.env.ADMIN_EMAIL || "admin@techpath.site").toLowerCase().trim();
    const adminPassword = process.env.ADMIN_PASSWORD || "ChangeMeStrong!2026";
    const adminName = (process.env.ADMIN_NAME || "TechPath Admin").trim();

    const passwordHash = await User.hashPassword(adminPassword);
    admin = await User.create({
      name: adminName,
      email: adminEmail,
      passwordHash,
      role: "admin",
      isActive: true
    });
    console.log(`Created initial admin account: ${admin.email}`);
    if (adminPassword === "ChangeMeStrong!2026") {
      console.warn("WARNING: Default admin password was used. Change it immediately after login!");
    }
  } else {
    console.log(`Admin account already exists: ${admin.email}`);
  }

  // 3. Load legacy data
  const { resources, universities } = loadLegacyData();

  // 4. Seed resources idempotently (skip exact title+subject+type+medium+driveUrl matches)
  const existingResources = await Resource.find(
    {},
    { title: 1, subject: 1, type: 1, medium: 1, driveUrl: 1 }
  ).lean();
  const existingKeySet = new Set(
    existingResources.map((r) => `${r.title}|${r.subject}|${r.type}|${r.medium}|${r.driveUrl}`)
  );

  const toInsert = [];
  let skippedDupInSeed = 0;

  for (const raw of resources) {
    const cleaned = cleanResource(raw);
    const key = `${cleaned.title}|${cleaned.subject}|${cleaned.type}|${cleaned.medium}|${cleaned.driveUrl}`;
    if (existingKeySet.has(key)) {
      skippedDupInSeed++;
      continue;
    }
    existingKeySet.add(key);
    toInsert.push({ ...cleaned, createdBy: admin._id, updatedBy: admin._id });
  }

  if (toInsert.length > 0) {
    await Resource.insertMany(toInsert);
  }
  console.log(`Resources seeded: ${toInsert.length} added, ${skippedDupInSeed} already existed/deduped.`);

  // 5. Seed universities idempotently
  let uniAdded = 0;
  let uniSkipped = 0;
  for (let i = 0; i < universities.length; i++) {
    const u = universities[i];
    const code = String(u.id || u.shortName).toUpperCase().trim();
    const exists = await University.findOne({ code });
    if (exists) {
      uniSkipped++;
      continue;
    }
    await University.create({
      code,
      name: String(u.name).trim(),
      shortName: String(u.shortName || code).toUpperCase().trim(),
      websiteUrl: String(u.websiteUrl || "").trim(),
      intro: String(u.intro || "").trim(),
      logo: String(u.logo || "🎓").trim(),
      colorClass: u.colorClass || "coral",
      courses: (u.courses || []).map((c) => ({
        name: String(c.name).trim(),
        driveUrl: String(c.driveUrl).trim()
      })),
      order: i,
      isPublished: true
    });
    uniAdded++;
  }
  console.log(`Universities seeded: ${uniAdded} added, ${uniSkipped} already existed.`);

  console.log(
    "\nReminder: Verify these duplicate Google Drive URLs in the Admin Panel:\n" +
      "  1. BST 2018 NWP Grade 12 & Grade 13 (shared 1sza8dp0QY0NxR9MWnSCsuH-Ue6QJ-D0r)\n" +
      "  2. SEUSL & SUSL BET Course (shared 1mC7X6cXuO1x2ispen7dD5QFroZUNEIzm)\n" +
      "  3. Agricultural Science Teachers' Guide - Grade 12 (two different URLs with same title)\n"
  );

  await mongoose.disconnect();
  console.log("Seed completed successfully.");
}

seed().catch(async (err) => {
  console.error("Seed failed:", err);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
