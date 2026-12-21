require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { connectDB } = require("../src/config/db");
const User = require("../src/models/User");
const { Resource } = require("../src/models/Resource");
const University = require("../src/models/University");
const Subject = require("../src/models/Subject");
const ResourceType = require("../src/models/ResourceType");
const Medium = require("../src/models/Medium");
const Setting = require("../src/models/Setting");

const DEFAULT_SUBJECTS = [
  {
    name: "Engineering Technology",
    code: "ET",
    slug: "et",
    displayLines: ["Engineering", "Technology"],
    icon: "⚙",
    colorClass: "coral",
    description: "Find Engineering Technology past papers, textbooks, teachers' guides and model papers in one focused page.",
    order: 0
  },
  {
    name: "Science for Technology",
    code: "SFT",
    slug: "sft",
    displayLines: ["Science for", "Technology"],
    icon: "◉",
    colorClass: "violet",
    description: "Find Science for Technology past papers, textbooks, teachers' guides and model papers in one focused page.",
    order: 1
  },
  {
    name: "Information & Communication Technology",
    code: "ICT",
    slug: "ict",
    displayLines: ["Information &", "Communication Tech"],
    icon: "</>",
    colorClass: "yellow",
    description: "Find Information & Communication Technology past papers, textbooks, teachers' guides and model papers in one focused page.",
    order: 2
  },
  {
    name: "Bio Systems Technology",
    code: "BST",
    slug: "bst",
    displayLines: ["Bio Systems", "Technology"],
    icon: "✿",
    colorClass: "mint",
    description: "Find Bio Systems Technology past papers, textbooks, teachers' guides and model papers in one focused page.",
    order: 3
  },
  {
    name: "Agricultural Science",
    code: "AGRI",
    slug: "agri",
    displayLines: ["Agricultural", "Science"],
    icon: "☼",
    colorClass: "sky",
    description: "Find Agricultural Science past papers, textbooks, teachers' guides and model papers in one focused page.",
    order: 4
  }
];

const DEFAULT_TYPES = [
  { name: "Past Paper", label: "Past papers", cssClass: "paper", order: 0 },
  { name: "Textbook", label: "Textbooks", cssClass: "book", order: 1 },
  { name: "Teachers' Guide", label: "Teachers' guides", cssClass: "guide", order: 2 },
  { name: "Model Paper", label: "Model papers", cssClass: "model", order: 3 },
  { name: "Question-wise Paper", label: "Question-wise papers", cssClass: "question", order: 4 },
  { name: "Province Paper", label: "Province papers", cssClass: "province", order: 5 },
  { name: "Extra Notes", label: "Extra notes", cssClass: "notes", order: 6 }
];

const DEFAULT_MEDIUMS = [
  { name: "Sinhala", order: 0 },
  { name: "English", order: 1 },
  { name: "Tamil", order: 2 }
];

function findLegacyFile() {
  const candidates = [
    path.join(__dirname, "legacy-resources.js"),
    path.join(__dirname, "..", "resources.js")
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function cleanResource(item) {
  const title = String(item.title || "").trim();
  let year = item.year ? Number(item.year) : null;
  let driveUrl = String(item.driveUrl || "").trim();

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

  // 1. Ensure site settings include all dynamic content defaults
  const settings = await Setting.getSiteSettings();
  if (!settings.heroEyebrow) settings.heroEyebrow = "Built for Sri Lankan A/L Technology students";
  if (!settings.heroSubtitle) {
    settings.heroSubtitle =
      "Past papers, textbooks, teachers' guides and model papers in one focused place. Less searching. More learning.";
  }
  if (!settings.tickerItems || settings.tickerItems.length === 0) {
    settings.tickerItems = ["PAST PAPERS", "TEXTBOOKS", "TEACHERS' GUIDES", "MODEL PAPERS"];
  }
  if (!settings.studySteps || settings.studySteps.length === 0) {
    settings.studySteps = [
      { number: "01", title: "Learn the concept", description: "Start with the textbook and teachers' guide. Build the foundation before memorising." },
      { number: "02", title: "Test yourself", description: "Complete a past or model paper under timed exam conditions." },
      { number: "03", title: "Fix the gaps", description: "Mark honestly, revisit weak areas and repeat until the method feels natural." }
    ];
  }
  if (!settings.quotePrefix) settings.quotePrefix = "Small steps. Clear focus.";
  if (!settings.quoteHighlight) settings.quoteHighlight = "Big results.";
  if (!settings.footerTagline) settings.footerTagline = "Resources for the next generation of Sri Lankan technology students.";
  if (!settings.footerCredit) settings.footerCredit = "TechPath. Made for A/L students.";
  if (settings.showUniversityCard === undefined) settings.showUniversityCard = true;
  await settings.save();
  console.log("Site settings & dynamic content synced to MongoDB.");

  // 2. Seed Subjects
  let subjAdded = 0;
  for (const s of DEFAULT_SUBJECTS) {
    const res = await Subject.updateOne({ code: s.code }, { $setOnInsert: s }, { upsert: true });
    if (res.upsertedCount > 0) subjAdded++;
  }
  console.log(`Subjects synced: ${subjAdded} added.`);

  // 3. Seed Resource Types
  let typesAdded = 0;
  for (const t of DEFAULT_TYPES) {
    const res = await ResourceType.updateOne({ name: t.name }, { $setOnInsert: t }, { upsert: true });
    if (res.upsertedCount > 0) typesAdded++;
  }
  console.log(`Resource types synced: ${typesAdded} added.`);

  // 4. Seed Mediums
  let medAdded = 0;
  for (const m of DEFAULT_MEDIUMS) {
    const res = await Medium.updateOne({ name: m.name }, { $setOnInsert: m }, { upsert: true });
    if (res.upsertedCount > 0) medAdded++;
  }
  console.log(`Mediums synced: ${medAdded} added.`);

  // 5. Ensure initial admin account exists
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
  } else {
    console.log(`Admin account already exists: ${admin.email}`);
  }

  // 6. Import legacy resources.js if present
  const legacyFile = findLegacyFile();
  if (legacyFile) {
    const code = fs.readFileSync(legacyFile, "utf8");
    const { resources, universities } = new Function(code + "\nreturn { resources, universities };")();

    const existingResources = await Resource.find(
      {},
      { title: 1, subject: 1, type: 1, medium: 1, driveUrl: 1 }
    ).lean();
    const existingKeySet = new Set(
      existingResources.map((r) => `${r.title}|${r.subject}|${r.type}|${r.medium}|${r.driveUrl}`)
    );

    const toInsert = [];
    let skipped = 0;
    for (const raw of resources) {
      const cleaned = cleanResource(raw);
      const key = `${cleaned.title}|${cleaned.subject}|${cleaned.type}|${cleaned.medium}|${cleaned.driveUrl}`;
      if (existingKeySet.has(key)) {
        skipped++;
        continue;
      }
      existingKeySet.add(key);
      toInsert.push({ ...cleaned, createdBy: admin._id, updatedBy: admin._id });
    }
    if (toInsert.length > 0) await Resource.insertMany(toInsert);
    console.log(`Resources synced from legacy file: ${toInsert.length} added, ${skipped} already present.`);

    let uniAdded = 0;
    for (let i = 0; i < universities.length; i++) {
      const u = universities[i];
      const uCode = String(u.id || u.shortName).toUpperCase().trim();
      const exists = await University.findOne({ code: uCode });
      if (exists) continue;
      await University.create({
        code: uCode,
        name: String(u.name).trim(),
        shortName: String(u.shortName || uCode).toUpperCase().trim(),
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
    console.log(`Universities synced from legacy file: ${uniAdded} added.`);
  } else {
    console.log("No legacy resources.js file present (all data already managed in MongoDB).");
  }

  await mongoose.disconnect();
  console.log("Seed completed successfully.");
}

seed().catch(async (err) => {
  console.error("Seed failed:", err);
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
