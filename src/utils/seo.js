const fs = require("fs");
const path = require("path");
const { Resource } = require("../models/Resource");
const Subject = require("../models/Subject");
const University = require("../models/University");
const ResourceType = require("../models/ResourceType");
const Setting = require("../models/Setting");
const { getCachedSettings } = require("./settingsCache");
const { isValidObjectId } = require("./validate");

const publicDir = path.join(__dirname, "..", "..", "public");
const templateCache = new Map();
const MEDIUM_ORDER = ["Sinhala", "English", "Tamil"];

function getSiteUrl() {
  const configured = String(process.env.SITE_URL || "https://techpath.site").trim();
  return configured.replace(/\/+$/, "");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
}

function truncateText(text, maxLen = 160) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen - 1).trimEnd() + "…";
}

function sortMediums(mediums) {
  return [...new Set((mediums || []).map((m) => String(m || "").trim()).filter(Boolean))].sort((a, b) => {
    const ia = MEDIUM_ORDER.indexOf(a);
    const ib = MEDIUM_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

function formatList(items) {
  const list = (items || []).filter(Boolean);
  if (list.length === 0) return "";
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list.slice(0, -1).join(", ")}, and ${list[list.length - 1]}`;
}

function readTemplate(filename) {
  if (process.env.NODE_ENV === "production" && templateCache.has(filename)) {
    return templateCache.get(filename);
  }
  const html = fs.readFileSync(path.join(publicDir, filename), "utf8");
  if (process.env.NODE_ENV === "production") {
    templateCache.set(filename, html);
  }
  return html;
}

function buildHeadMeta({
  title,
  description,
  canonicalUrl,
  ogType = "website",
  imageUrl,
  imageAlt = "TechPath — Sri Lankan A/L Technology Resource Hub",
  robots = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
  structuredData = []
}) {
  const siteUrl = getSiteUrl();
  const ogImage = imageUrl || `${siteUrl}/techpath.png`;
  const cleanTitle = escapeHtml(title);
  const cleanDesc = escapeHtml(truncateText(description, 165));
  const cleanUrl = escapeHtml(canonicalUrl);
  const cleanImg = escapeHtml(ogImage);
  const cleanAlt = escapeHtml(imageAlt);

  const lines = [
    `<title>${cleanTitle}</title>`,
    `<meta name="description" content="${cleanDesc}">`,
    `<meta name="robots" content="${escapeHtml(robots)}">`,
    `<meta name="theme-color" content="#ff6b4a">`,
    `<link rel="canonical" href="${cleanUrl}">`,
    `<meta property="og:type" content="${escapeHtml(ogType)}">`,
    `<meta property="og:site_name" content="TechPath">`,
    `<meta property="og:locale" content="en_LK">`,
    `<meta property="og:title" content="${cleanTitle}">`,
    `<meta property="og:description" content="${cleanDesc}">`,
    `<meta property="og:url" content="${cleanUrl}">`,
    `<meta property="og:image" content="${cleanImg}">`,
    `<meta property="og:image:alt" content="${cleanAlt}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${cleanTitle}">`,
    `<meta name="twitter:description" content="${cleanDesc}">`,
    `<meta name="twitter:image" content="${cleanImg}">`,
    `<meta name="twitter:image:alt" content="${cleanAlt}">`
  ];

  for (const schema of structuredData) {
    lines.push(`<script type="application/ld+json">${safeJsonLd(schema)}</script>`);
  }

  return lines.join("\n  ");
}

function injectSeoBlock(html, metaOptions) {
  const block = `<!-- SEO_META_START -->\n  ${buildHeadMeta(metaOptions)}\n  <!-- SEO_META_END -->`;
  return html.replace(/<!-- SEO_META_START -->[\s\S]*?<!-- SEO_META_END -->/, block);
}

function replaceElementInner(html, id, innerHtml) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(<([a-z0-9]+)[^>]*\\bid="${escapedId}"[^>]*>)[\\s\\S]*?(<\\/\\2>)`, "i");
  return html.replace(re, `$1${innerHtml}$3`);
}

function buildResourcePreviewCards(items, typeMap, subjectMap) {
  return items
    .map((item, index) => {
      const cls = typeMap.get(item.type) || "paper";
      const code = subjectMap.get(item.subject)?.code || "TECH";
      const delay = Math.min(index, 12) * 45;
      const detailHref = item._id ? `/resources/${encodeURIComponent(item._id)}` : "/resources";
      const driveHref = item._id ? `/api/resources/${encodeURIComponent(item._id)}/open` : item.driveUrl || "#";
      const clicksBadge =
        typeof item.clickCount === "number" && item.clickCount > 0
          ? `<span>${item.clickCount} views</span>`
          : "";
      return `
      <article class="resource-card" style="--delay:${delay}ms">
        <div class="resource-card-top">
          <span class="resource-type ${escapeHtml(cls)}">${escapeHtml(item.type)}</span>
          <span class="subject-code">${escapeHtml(code)}</span>
        </div>
        <div class="file-art ${escapeHtml(cls)}">
          <span>${escapeHtml(item.year || "")}</span>
          <b>${escapeHtml(code)}</b>
          <i></i>
        </div>
        <div class="resource-body">
          <p>${escapeHtml(item.subject)}</p>
          <h3><a class="resource-title-link" href="${escapeHtml(detailHref)}">${escapeHtml(item.title)}</a></h3>
          <div class="resource-meta">
            <span>${escapeHtml(item.medium)}</span>
            <span>PDF / Drive</span>
            ${clicksBadge}
          </div>
        </div>
        <a class="drive-link" href="${escapeHtml(driveHref)}" target="_blank" rel="noopener noreferrer">
          Open in Google Drive <span>&#8599;</span>
        </a>
      </article>`;
    })
    .join("");
}

/**
 * Render `/` (homepage) with live settings, crawlable subject/resource links, and structured data.
 */
async function renderHomePage() {
  const siteUrl = getSiteUrl();
  let html = readTemplate("index.html");

  let settings = {};
  let subjects = [];
  let totalResources = 0;
  let years = [];
  let latestResources = [];
  let typeDocs = [];

  try {
    [settings, subjects, totalResources, years, latestResources, typeDocs] = await Promise.all([
      getCachedSettings(),
      Subject.find({ isPublished: true }).sort({ order: 1, name: 1 }).lean(),
      Resource.countDocuments({ isPublished: true }),
      Resource.distinct("year", { isPublished: true, year: { $ne: null } }),
      Resource.find({ isPublished: true })
        .sort({ year: -1, createdAt: -1 })
        .limit(9)
        .select("title type subject year medium driveUrl clickCount")
        .lean(),
      ResourceType.find({ isActive: true }).lean()
    ]);
  } catch (err) {
    console.error("SEO home render fallback:", err.message);
  }

  const sortedYears = years.filter(Boolean).sort((a, b) => a - b);
  const minYear = sortedYears[0];
  const maxYear = sortedYears[sortedYears.length - 1];
  const countText = totalResources > 0 ? `${totalResources}+ ` : "";

  const description =
    settings.heroSubtitle && settings.heroSubtitle !== "Loading..."
      ? `${settings.heroSubtitle} Browse ${countText}free Sri Lankan A/L Technology past papers, textbooks and guides.`
      : `Access ${countText}free Sri Lankan G.C.E. A/L Technology past papers, textbooks, teachers' guides and model papers in one focused place.`;

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "TechPath",
      url: `${siteUrl}/`,
      description,
      inLanguage: "en",
      potentialAction: {
        "@type": "SearchAction",
        target: `${siteUrl}/resources?q={search_term_string}`,
        "query-input": "required name=search_term_string"
      }
    },
    {
      "@context": "https://schema.org",
      "@type": "EducationalOrganization",
      name: "TechPath",
      url: `${siteUrl}/`,
      logo: `${siteUrl}/techpath.png`,
      email: "contact@techpath.site",
      contactPoint: {
        "@type": "ContactPoint",
        email: "contact@techpath.site",
        contactType: "customer support"
      },
      description: "Free Sri Lankan G.C.E. A/L Technology stream learning resource hub.",
      areaServed: { "@type": "Country", name: "Sri Lanka" }
    }
  ];

  html = injectSeoBlock(html, {
    title: "TechPath | Free A/L Technology Past Papers, Textbooks & Study Hub",
    description,
    canonicalUrl: `${siteUrl}/`,
    structuredData
  });

  if (settings.heroEyebrow) {
    html = replaceElementInner(html, "heroEyebrow", `<span></span> ${escapeHtml(settings.heroEyebrow)}`);
  }
  const subtitleText =
    settings.heroSubtitle ||
    "Past papers, textbooks, teachers' guides and model papers in one focused place. Less searching. More learning.";
  html = replaceElementInner(html, "heroSubtitle", escapeHtml(subtitleText));

  if (minYear && maxYear) {
    html = replaceElementInner(html, "heroYearRange", `${escapeHtml(minYear)}—${escapeHtml(maxYear)}`);
  }

  if (Array.isArray(settings.tickerItems) && settings.tickerItems.length) {
    const chunk = settings.tickerItems.map((i) => `<span>${escapeHtml(i)}</span><b>&#10022;</b>`).join("");
    html = replaceElementInner(html, "tickerTrack", chunk + chunk);
  }

  if (subjects.length) {
    const cards = subjects.map((s) => {
      const titleHtml =
        s.displayLines && s.displayLines.length
          ? s.displayLines.map(escapeHtml).join("<br>")
          : escapeHtml(s.name);
      return `
        <a class="subject-card ${escapeHtml(s.colorClass || "coral")} reveal" href="/subjects/${encodeURIComponent(s.slug)}" data-subject-slug="${escapeHtml(s.slug)}">
          <span class="subject-icon">${escapeHtml(s.icon || "📘")}</span>
          <small>${escapeHtml(s.code)}</small>
          <h3>${titleHtml}</h3>
          <span class="card-arrow">&#8599;</span>
        </a>`;
    });
    if (settings.showUniversityCard !== false) {
      cards.push(`
        <a class="subject-card pink reveal" href="/universities" data-href="/universities">
          <span class="subject-icon">&#127891;</span>
          <small>UNI</small>
          <h3>University &amp;<br>Degrees</h3>
          <span class="card-arrow">&#8599;</span>
        </a>`);
    }
    html = replaceElementInner(html, "subjectGrid", cards.join(""));
  }

  if (latestResources.length) {
    const typeMap = new Map(typeDocs.map((t) => [t.name, t.cssClass]));
    const subjectMap = new Map(subjects.map((s) => [s.name, s]));
    html = replaceElementInner(
      html,
      "resourceGrid",
      buildResourcePreviewCards(latestResources, typeMap, subjectMap)
    );
  }

  if (Array.isArray(settings.studySteps) && settings.studySteps.length) {
    html = replaceElementInner(
      html,
      "studySteps",
      settings.studySteps
        .map(
          (s) => `
          <article>
            <span>${escapeHtml(s.number)}</span>
            <div><h3>${escapeHtml(s.title)}</h3><p>${escapeHtml(s.description)}</p></div>
          </article>`
        )
        .join("")
    );
  }

  if (settings.quotePrefix || settings.quoteHighlight) {
    html = replaceElementInner(
      html,
      "quoteBandText",
      `${escapeHtml(settings.quotePrefix || "")} <em>${escapeHtml(settings.quoteHighlight || "")}</em>`
    );
  }
  if (settings.footerTagline) {
    html = replaceElementInner(html, "footerTagline", escapeHtml(settings.footerTagline));
  }
  if (settings.footerCredit) {
    html = replaceElementInner(html, "footerCredit", escapeHtml(settings.footerCredit));
  }

  return html;
}

/**
 * Render `/resources` with server-rendered paginated resource links and CollectionPage schema.
 */
async function renderResourcesPage(query = {}) {
  const siteUrl = getSiteUrl();
  let html = readTemplate("resources.html");
  const PAGE_LIMIT = 24;
  const pageNum = Math.max(1, parseInt(query.page, 10) || 1);
  const skip = (pageNum - 1) * PAGE_LIMIT;

  let totalResources = 0;
  let subjects = [];
  let activeMediums = [];
  let pageItems = [];
  let typeDocs = [];

  try {
    [totalResources, subjects, activeMediums, pageItems, typeDocs] = await Promise.all([
      Resource.countDocuments({ isPublished: true }),
      Subject.find({ isPublished: true }).sort({ order: 1 }).lean(),
      Resource.distinct("medium", { isPublished: true }),
      Resource.find({ isPublished: true })
        .sort({ year: -1, createdAt: -1 })
        .skip(skip)
        .limit(PAGE_LIMIT)
        .select("title type subject year medium driveUrl clickCount")
        .lean(),
      ResourceType.find({ isActive: true }).lean()
    ]);
  } catch (err) {
    console.error("SEO resources render fallback:", err.message);
  }

  const totalPages = Math.max(1, Math.ceil(totalResources / PAGE_LIMIT));
  const clampedPage = Math.min(pageNum, totalPages);
  const subjectNames = subjects.map((s) => s.name).join(", ") || "ET, SFT, ICT, BST, and Agricultural Science";
  const pageSuffix = clampedPage > 1 ? ` — Page ${clampedPage}` : "";
  const title =
    totalResources > 0
      ? `Resource Library (${totalResources}+ Materials)${pageSuffix} | TechPath`
      : `Resource Library${pageSuffix} | TechPath`;
  const description = `Search and download ${totalResources > 0 ? `${totalResources}+ ` : ""}free Sri Lankan A/L Technology past papers, textbooks, teachers' guides and model papers across ${subjectNames}.`;
  const canonicalUrl = clampedPage > 1 ? `${siteUrl}/resources?page=${clampedPage}` : `${siteUrl}/resources`;

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `TechPath Resource Library${pageSuffix}`,
      url: canonicalUrl,
      description,
      isPartOf: { "@type": "WebSite", name: "TechPath", url: `${siteUrl}/` }
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
        { "@type": "ListItem", position: 2, name: "Resource Library", item: `${siteUrl}/resources` }
      ]
    }
  ];

  html = injectSeoBlock(html, {
    title,
    description,
    canonicalUrl,
    structuredData
  });

  if (totalResources > 0) {
    html = replaceElementInner(html, "libraryCount", String(totalResources));
    html = replaceElementInner(html, "resultCount", String(totalResources));
  }
  if (activeMediums.length > 0) html = replaceElementInner(html, "libraryMediums", String(activeMediums.length));
  if (subjects.length > 0) html = replaceElementInner(html, "librarySubjects", String(subjects.length));

  if (pageItems.length) {
    const typeMap = new Map(typeDocs.map((t) => [t.name, t.cssClass]));
    const subjectMap = new Map(subjects.map((s) => [s.name, s]));
    html = replaceElementInner(
      html,
      "libraryGrid",
      buildResourcePreviewCards(pageItems, typeMap, subjectMap)
    );
  }

  if (totalPages > 1) {
    const prevLink =
      clampedPage > 1
        ? `<a class="page-btn" href="${clampedPage - 1 === 1 ? "/resources" : `/resources?page=${clampedPage - 1}`}" data-page="${clampedPage - 1}">&#8592; Prev</a>`
        : `<span class="page-btn disabled" aria-disabled="true">&#8592; Prev</span>`;
    const nextLink =
      clampedPage < totalPages
        ? `<a class="page-btn" href="/resources?page=${clampedPage + 1}" data-page="${clampedPage + 1}">Next &#8594;</a>`
        : `<span class="page-btn disabled" aria-disabled="true">Next &#8594;</span>`;
    html = replaceElementInner(
      html,
      "libraryPagination",
      `${prevLink}<span class="page-indicator">Page <b>${clampedPage}</b> of <b>${totalPages}</b></span>${nextLink}`
    );
  }

  return html;
}

/**
 * Render `/subjects` or `/subjects/:slug`.
 * Ensures a unique title, H1, meta description, and short visible intro per subject
 * using subject name, short code, "past papers", and actual available mediums, plus crawlable links to every resource.
 */
async function renderSubjectPage(rawSlug = "") {
  const siteUrl = getSiteUrl();
  let html = readTemplate("subject.html");
  const slugInput = String(rawSlug || "").trim().toLowerCase();

  let subjects = [];
  let typeDocs = [];
  try {
    [subjects, typeDocs] = await Promise.all([
      Subject.find({ isPublished: true }).sort({ order: 1, name: 1 }).lean(),
      ResourceType.find({ isActive: true }).lean()
    ]);
  } catch (err) {
    console.error("SEO subject render fallback:", err.message);
  }

  let subjectObj = null;
  if (slugInput) {
    subjectObj =
      subjects.find(
        (s) => s.slug.toLowerCase() === slugInput || s.code.toLowerCase() === slugInput
      ) || null;
    if (!subjectObj && subjects.length > 0) {
      return { notFound: true };
    }
  } else {
    subjectObj = subjects[0] || null;
  }

  if (!subjectObj) {
    html = injectSeoBlock(html, {
      title: "Subject Materials | TechPath",
      description: "Explore Sri Lankan A/L Technology subject past papers, textbooks, teachers' guides and model papers.",
      canonicalUrl: `${siteUrl}/subjects`
    });
    return { notFound: false, html };
  }

  let total = 0;
  let rawMediums = [];
  let years = [];
  let subjectItems = [];

  try {
    [total, rawMediums, years, subjectItems] = await Promise.all([
      Resource.countDocuments({ isPublished: true, subject: subjectObj.name }),
      Resource.distinct("medium", { isPublished: true, subject: subjectObj.name }),
      Resource.distinct("year", { isPublished: true, subject: subjectObj.name, year: { $ne: null } }),
      Resource.find({ isPublished: true, subject: subjectObj.name })
        .sort({ year: -1, createdAt: -1 })
        .select("title type subject year medium driveUrl clickCount")
        .lean()
    ]);
  } catch (err) {
    console.error("SEO subject items fallback:", err.message);
  }

  const mediums = sortMediums(rawMediums);
  const mediumText = formatList(mediums);
  const canonicalUrl = `${siteUrl}/subjects/${encodeURIComponent(subjectObj.slug)}`;
  const validYears = years.filter(Boolean).sort((a, b) => a - b);
  const yearSpan =
    validYears.length >= 2
      ? ` (${validYears[0]}–${validYears[validYears.length - 1]})`
      : validYears.length === 1
      ? ` (${validYears[0]})`
      : "";

  const pageTitle = `${subjectObj.name} (${subjectObj.code}) Past Papers | TechPath`;
  const h1Text = `${subjectObj.name} (${subjectObj.code}) Past Papers`;
  const description = mediums.length
    ? `Browse ${total} free ${subjectObj.name} (${subjectObj.code}) past papers, textbooks and study guides in ${mediumText} medium${yearSpan} on TechPath.`
    : `Explore free ${subjectObj.name} (${subjectObj.code}) past papers, textbooks, teachers' guides and model papers on TechPath.`;
  const introText = mediums.length
    ? `Access ${subjectObj.name} (${subjectObj.code}) past papers, textbooks, teachers' guides and model papers available in ${mediumText} medium${yearSpan}.`
    : `Access ${subjectObj.name} (${subjectObj.code}) past papers, textbooks, teachers' guides and model papers in one focused collection.`;

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: h1Text,
      url: canonicalUrl,
      description,
      isPartOf: { "@type": "WebSite", name: "TechPath", url: `${siteUrl}/` }
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
        { "@type": "ListItem", position: 2, name: "Resources", item: `${siteUrl}/resources` },
        { "@type": "ListItem", position: 3, name: subjectObj.name, item: canonicalUrl }
      ]
    }
  ];

  if (subjectItems.length) {
    structuredData.push({
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `${subjectObj.name} Resources`,
      numberOfItems: total,
      itemListElement: subjectItems.slice(0, 50).map((r, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: r.title,
        url: `${siteUrl}/resources/${encodeURIComponent(r._id)}`
      }))
    });
  }

  html = injectSeoBlock(html, {
    title: pageTitle,
    description,
    canonicalUrl,
    structuredData
  });

  html = replaceElementInner(html, "subjectTitle", escapeHtml(h1Text));
  html = replaceElementInner(html, "subjectIntro", escapeHtml(introText));
  html = replaceElementInner(html, "subjectCodeLarge", escapeHtml(subjectObj.code));
  html = replaceElementInner(html, "materialsHeading", `${escapeHtml(subjectObj.code)} materials`);
  html = replaceElementInner(html, "subjectCount", String(total));
  html = replaceElementInner(html, "subjectMediums", String(mediums.length));
  html = replaceElementInner(html, "subjectYears", String(validYears.length));

  if (subjectItems.length) {
    const typeMap = new Map(typeDocs.map((t) => [t.name, t.cssClass]));
    const subjectMap = new Map(subjects.map((s) => [s.name, s]));
    html = replaceElementInner(
      html,
      "subjectResourceGrid",
      buildResourcePreviewCards(subjectItems, typeMap, subjectMap)
    );
  }

  return { notFound: false, html };
}

/**
 * Render `/resources/:id` dedicated crawlable page for an individual study resource.
 */
async function renderResourceDetailPage(rawId = "") {
  const id = String(rawId || "").trim();
  if (!isValidObjectId(id)) {
    return { notFound: true };
  }

  const siteUrl = getSiteUrl();
  let resource = null;
  let subjects = [];
  let typeDocs = [];

  try {
    [resource, subjects, typeDocs] = await Promise.all([
      Resource.findOne({ _id: id, isPublished: true }).lean(),
      Subject.find({ isPublished: true }).lean(),
      ResourceType.find({ isActive: true }).lean()
    ]);
  } catch (err) {
    console.error("SEO resource detail fallback:", err.message);
    return { notFound: true };
  }

  if (!resource) {
    return { notFound: true };
  }

  let relatedItems = [];
  try {
    relatedItems = await Resource.find({
      isPublished: true,
      subject: resource.subject,
      _id: { $ne: resource._id }
    })
      .sort({ year: -1, createdAt: -1 })
      .limit(6)
      .select("title type subject year medium driveUrl clickCount")
      .lean();
  } catch {}

  const subjectMap = new Map(subjects.map((s) => [s.name, s]));
  const typeMap = new Map(typeDocs.map((t) => [t.name, t.cssClass]));
  const subjectObj = subjectMap.get(resource.subject) || null;
  const subjectCode = subjectObj?.code || "TECH";
  const subjectSlug = subjectObj?.slug || "";
  const canonicalUrl = `${siteUrl}/resources/${encodeURIComponent(resource._id)}`;

  const yearLabel = resource.year ? ` (${resource.year})` : "";
  const pageTitle = `${resource.title} — ${subjectCode} ${resource.type} | TechPath`;
  const description = resource.description
    ? `${resource.description} ${resource.subject} (${subjectCode}) ${resource.type} in ${resource.medium} medium${yearLabel}.`
    : `Download ${resource.title} for ${resource.subject} (${subjectCode}) in ${resource.medium} medium${yearLabel} on TechPath.`;

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "LearningResource",
      name: resource.title,
      learningResourceType: resource.type,
      educationalLevel: "G.C.E. Advanced Level (A/L)",
      inLanguage: resource.medium,
      about: resource.subject,
      url: canonicalUrl,
      isAccessibleForFree: true,
      provider: { "@type": "EducationalOrganization", name: "TechPath", url: `${siteUrl}/` }
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
        { "@type": "ListItem", position: 2, name: "Resources", item: `${siteUrl}/resources` },
        ...(subjectSlug
          ? [{ "@type": "ListItem", position: 3, name: resource.subject, item: `${siteUrl}/subjects/${encodeURIComponent(subjectSlug)}` }]
          : []),
        { "@type": "ListItem", position: subjectSlug ? 4 : 3, name: resource.title, item: canonicalUrl }
      ]
    }
  ];

  let html = readTemplate("resource.html");
  html = injectSeoBlock(html, {
    title: pageTitle,
    description,
    canonicalUrl,
    structuredData
  });

  html = replaceElementInner(html, "resourceOverline", escapeHtml(`${resource.subject} • ${resource.type}`));
  html = replaceElementInner(html, "resourceTitle", escapeHtml(resource.title));
  html = replaceElementInner(html, "resourceSummary", escapeHtml(description));
  html = replaceElementInner(html, "resourceTypeMeta", escapeHtml(resource.type));
  html = replaceElementInner(html, "resourceMediumMeta", escapeHtml(resource.medium));
  html = replaceElementInner(html, "resourceYearMeta", escapeHtml(resource.year ? String(resource.year) : "All years"));
  html = replaceElementInner(html, "resourceCodeBadge", escapeHtml(subjectCode));
  html = replaceElementInner(html, "resourceSubjectBadge", escapeHtml(resource.subject));
  html = replaceElementInner(html, "relatedHeading", `More ${escapeHtml(subjectCode)} materials`);

  html = html.replace(
    /<a class="button primary" id="resourceDriveBtn"[^>]*>/i,
    `<a class="button primary" id="resourceDriveBtn" href="/api/resources/${escapeHtml(encodeURIComponent(resource._id))}/open" target="_blank" rel="noopener noreferrer">`
  );

  if (subjectSlug) {
    html = html.replace(
      /<a class="button secondary" id="resourceSubjectBtn"[^>]*>/i,
      `<a class="button secondary" id="resourceSubjectBtn" href="/subjects/${escapeHtml(encodeURIComponent(subjectSlug))}">`
    );
    html = html.replace(
      /<a class="back-link" id="resourceBackLink"[^>]*>/i,
      `<a class="back-link" id="resourceBackLink" href="/subjects/${escapeHtml(encodeURIComponent(subjectSlug))}">`
    );
    html = replaceElementInner(html, "resourceBackLink", `&#8592; Back to ${escapeHtml(subjectObj.name)}`);
  }

  if (subjectObj?.colorClass) {
    html = html.replace(
      /<div class="subject-badge reveal" id="resourceBadge">/i,
      `<div class="subject-badge reveal ${escapeHtml(subjectObj.colorClass)}" id="resourceBadge">`
    );
  }

  if (relatedItems.length) {
    html = replaceElementInner(
      html,
      "relatedResourceGrid",
      buildResourcePreviewCards(relatedItems, typeMap, subjectMap)
    );
  }

  return { notFound: false, html };
}

/**
 * Render `/universities` or `/universities/:code`. Returns `{ notFound: true }` for unknown explicit codes.
 */
async function renderUniversityPage(rawCode = "") {
  const siteUrl = getSiteUrl();
  let html = readTemplate("university.html");
  const codeInput = String(rawCode || "").trim();

  let universities = [];
  try {
    universities = await University.find({ isPublished: true }).sort({ order: 1, name: 1 }).lean();
  } catch (err) {
    console.error("SEO university render fallback:", err.message);
  }

  if (codeInput) {
    const uni =
      universities.find((u) =>
        isValidObjectId(codeInput)
          ? String(u._id) === codeInput
          : u.code.toUpperCase() === codeInput.toUpperCase()
      ) || null;

    if (!uni && universities.length > 0) {
      return { notFound: true };
    }

    if (uni) {
      const canonicalUrl = `${siteUrl}/universities/${encodeURIComponent(uni.code)}`;
      const courseCount = (uni.courses || []).length;
      const description = uni.intro
        ? `${uni.intro} Explore ${courseCount} technology degree pathways at ${uni.name} (${uni.shortName}).`
        : `Explore ${courseCount} undergraduate technology degree pathways and syllabi offered at ${uni.name} (${uni.shortName}), Sri Lanka.`;

      const structuredData = [
        {
          "@context": "https://schema.org",
          "@type": "CollegeOrUniversity",
          name: uni.name,
          alternateName: uni.shortName,
          url: uni.websiteUrl || canonicalUrl,
          description: truncateText(description, 200)
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
            { "@type": "ListItem", position: 2, name: "Universities", item: `${siteUrl}/universities` },
            { "@type": "ListItem", position: 3, name: uni.name, item: canonicalUrl }
          ]
        },
        {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: `${uni.name} Degree Courses`,
          numberOfItems: courseCount,
          itemListElement: (uni.courses || []).map((c, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: c.name
          }))
        }
      ];

      html = injectSeoBlock(html, {
        title: `${uni.name} (${uni.shortName}) Technology Degrees | TechPath`,
        description,
        canonicalUrl,
        structuredData
      });

      html = html.replace('<div id="listView">', '<div id="listView" hidden>');
      html = html.replace('<div id="detailView" hidden>', '<div id="detailView">');
      html = replaceElementInner(html, "uniName", escapeHtml(uni.name));
      html = replaceElementInner(html, "uniIntro", escapeHtml(uni.intro || ""));
      html = replaceElementInner(html, "uniCourseCount", String(courseCount));
      html = replaceElementInner(html, "uniLogo", escapeHtml(uni.logo || "🎓"));
      html = replaceElementInner(html, "uniCode", escapeHtml(uni.shortName));
      if (uni.websiteUrl) {
        html = html.replace(
          /<a id="uniWebsite"[^>]*>/i,
          `<a id="uniWebsite" href="${escapeHtml(uni.websiteUrl)}" target="_blank" rel="noopener noreferrer" class="uni-website-btn">`
        );
      }

      if (courseCount > 0) {
        const courseCards = uni.courses
          .map(
            (course, index) => `
          <article class="resource-card" style="--delay:${Math.min(index, 12) * 45}ms">
            <div class="resource-card-top">
              <span class="resource-type degree">Degree</span>
              <span class="subject-code">${escapeHtml(uni.shortName)}</span>
            </div>
            <div class="file-art degree">
              <span>DEG</span>
              <b>${escapeHtml(uni.shortName)}</b>
              <i></i>
            </div>
            <div class="resource-body">
              <p>Undergraduate Pathway</p>
              <h3>${escapeHtml(course.name)}</h3>
              <div class="resource-meta">
                <span>State Institution</span>
                <span>Google Drive</span>
              </div>
            </div>
            <a class="drive-link" href="${escapeHtml(course.driveUrl)}" target="_blank" rel="noopener noreferrer">
              Open Syllabus Link <span>&#8599;</span>
            </a>
          </article>`
          )
          .join("");
        html = replaceElementInner(html, "courseGrid", courseCards);
      }

      return { notFound: false, html };
    }
  }

  // List view (/universities)
  const totalCourses = universities.reduce((sum, u) => sum + (u.courses?.length || 0), 0);
  const canonicalUrl = `${siteUrl}/universities`;
  const description = `Explore ${universities.length || 11} Sri Lankan state universities and ${totalCourses || "dozens of"} undergraduate technology degree pathways for A/L Technology students.`;

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Sri Lankan State Universities & Technology Degrees",
      url: canonicalUrl,
      description,
      isPartOf: { "@type": "WebSite", name: "TechPath", url: `${siteUrl}/` }
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
        { "@type": "ListItem", position: 2, name: "Universities & Degrees", item: canonicalUrl }
      ]
    }
  ];

  if (universities.length) {
    structuredData.push({
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Sri Lankan State Universities",
      numberOfItems: universities.length,
      itemListElement: universities.map((u, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: u.name,
        url: `${siteUrl}/universities/${encodeURIComponent(u.code)}`
      }))
    });
  }

  html = injectSeoBlock(html, {
    title: "Universities & Technology Degrees in Sri Lanka | TechPath",
    description,
    canonicalUrl,
    structuredData
  });

  if (universities.length) {
    html = replaceElementInner(html, "totalUnisCount", String(universities.length));
    html = replaceElementInner(html, "totalCoursesCount", String(totalCourses));
    const cards = universities
      .map(
        (uni) => `
      <a class="subject-card ${escapeHtml(uni.colorClass || "coral")} reveal" href="/universities/${encodeURIComponent(uni.code)}" data-uni="${escapeHtml(uni.code)}">
        <span class="subject-icon">${escapeHtml(uni.logo || "🎓")}</span>
        <small>${escapeHtml(uni.shortName)}</small>
        <h3>${escapeHtml(uni.name)}</h3>
        <span class="card-arrow">&#8599;</span>
      </a>`
      )
      .join("");
    html = replaceElementInner(html, "universityGrid", cards);
  }

  return { notFound: false, html };
}

function toLastMod(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function maxLastMod(values) {
  let maxMs = null;
  for (const v of values) {
    if (!v) continue;
    const d = v instanceof Date ? v : new Date(v);
    const ms = d.getTime();
    if (!Number.isNaN(ms) && (maxMs === null || ms > maxMs)) {
      maxMs = ms;
    }
  }
  return maxMs === null ? null : new Date(maxMs).toISOString().slice(0, 10);
}

/**
 * Generate dynamic XML sitemap from published Subjects, Resources, and Universities in MongoDB.
 */
async function generateSitemapXml() {
  const siteUrl = getSiteUrl();

  const results = await Promise.allSettled([
    Subject.find({ isPublished: true }).sort({ order: 1, name: 1 }).select("name slug updatedAt").lean(),
    University.find({ isPublished: true }).sort({ order: 1, name: 1 }).select("code updatedAt").lean(),
    Resource.find({ isPublished: true }).sort({ updatedAt: -1 }).select("_id subject updatedAt").lean(),
    Setting.findOne({ key: "site" }).select("updatedAt").lean()
  ]);

  const subjects = results[0].status === "fulfilled" ? results[0].value : [];
  const universities = results[1].status === "fulfilled" ? results[1].value : [];
  const resources = results[2].status === "fulfilled" ? results[2].value : [];
  const settings = results[3].status === "fulfilled" ? results[3].value : null;

  results.forEach((r, idx) => {
    if (r.status === "rejected") {
      console.error(`Sitemap query [${idx}] failed:`, r.reason?.message || r.reason);
    }
  });

  const latestResBySubject = new Map();
  for (const r of resources) {
    if (!r.subject || !r.updatedAt) continue;
    const prev = latestResBySubject.get(r.subject);
    if (!prev || new Date(r.updatedAt) > new Date(prev)) {
      latestResBySubject.set(r.subject, r.updatedAt);
    }
  }

  const latestResourceMod = maxLastMod(resources.map((r) => r.updatedAt));
  const latestUniMod = maxLastMod(universities.map((u) => u.updatedAt));
  const homeMod = maxLastMod([
    ...resources.map((r) => r.updatedAt),
    ...subjects.map((s) => s.updatedAt),
    ...universities.map((u) => u.updatedAt),
    settings?.updatedAt
  ]);

  const urls = [
    { loc: `${siteUrl}/`, lastmod: homeMod, changefreq: "weekly", priority: "1.0" },
    { loc: `${siteUrl}/resources`, lastmod: latestResourceMod, changefreq: "daily", priority: "0.9" },
    ...subjects.map((s) => ({
      loc: `${siteUrl}/subjects/${encodeURIComponent(s.slug)}`,
      lastmod: maxLastMod([s.updatedAt, latestResBySubject.get(s.name)]),
      changefreq: "weekly",
      priority: "0.85"
    })),
    ...resources.map((r) => ({
      loc: `${siteUrl}/resources/${encodeURIComponent(r._id)}`,
      lastmod: toLastMod(r.updatedAt),
      changefreq: "monthly",
      priority: "0.7"
    })),
    { loc: `${siteUrl}/universities`, lastmod: latestUniMod, changefreq: "monthly", priority: "0.8" },
    ...universities.map((u) => ({
      loc: `${siteUrl}/universities/${encodeURIComponent(u.code)}`,
      lastmod: toLastMod(u.updatedAt),
      changefreq: "monthly",
      priority: "0.75"
    }))
  ];

  const entries = urls
    .map((u) => {
      const lastmodLine = u.lastmod ? `\n    <lastmod>${escapeHtml(u.lastmod)}</lastmod>` : "";
      return `  <url>
    <loc>${escapeHtml(u.loc)}</loc>${lastmodLine}
    <changefreq>${escapeHtml(u.changefreq)}</changefreq>
    <priority>${escapeHtml(u.priority)}</priority>
  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

function generateRobotsTxt() {
  const siteUrl = getSiteUrl();
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /api/",
    "Disallow: /403",
    "Disallow: /404",
    "Disallow: /maintenance",
    "",
    `Sitemap: ${siteUrl}/sitemap.xml`,
    ""
  ].join("\n");
}

module.exports = {
  renderHomePage,
  renderResourcesPage,
  renderSubjectPage,
  renderResourceDetailPage,
  renderUniversityPage,
  generateSitemapXml,
  generateRobotsTxt
};
