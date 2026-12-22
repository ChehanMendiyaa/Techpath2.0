const {
  loadMeta,
  getSubjectByNameOrSlug,
  escapeHtml,
  renderResourceCard,
  renderErrorState,
  renderLoadingSkeleton,
  initCommonUI
} = window.TechPath;

initCommonUI();

const params = new URLSearchParams(window.location.search);
const pathMatch = window.location.pathname.match(/^\/subjects\/([^/]+)\/?$/i);
const slugFromPath = pathMatch ? decodeURIComponent(pathMatch[1]) : "";

const grid = document.querySelector("#subjectResourceGrid");
const typeFilters = document.querySelector("#subjectTypeFilters");
const emptyState = document.querySelector("#subjectEmptyState");
const search = document.querySelector("#subjectSearch");

let currentSubjectObj = null;
let activeType = "All";
let debounceTimer = null;

function buildTypeFilters(meta) {
  typeFilters.innerHTML =
    `<button class="filter active" data-type="All">All</button>` +
    (meta.types || [])
      .map(
        (t) => `<button class="filter" data-type="${escapeHtml(t.name)}">${escapeHtml(t.label || t.name)}</button>`
      )
      .join("");

  typeFilters.querySelectorAll(".filter").forEach((button) => {
    button.addEventListener("click", () => {
      typeFilters.querySelector(".filter.active")?.classList.remove("active");
      button.classList.add("active");
      activeType = button.dataset.type;
      renderSubjectResources();
    });
  });
}

function setSubjectType(type) {
  const filterButton = typeFilters.querySelector(`[data-type="${CSS.escape(type)}"]`);
  if (!filterButton) return;
  typeFilters.querySelector(".filter.active")?.classList.remove("active");
  filterButton.classList.add("active");
  activeType = type;
}

const MEDIUM_ORDER = ["Sinhala", "English", "Tamil"];

function formatList(items) {
  const list = [...new Set((items || []).filter(Boolean))].sort((a, b) => {
    const ia = MEDIUM_ORDER.indexOf(a);
    const ib = MEDIUM_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
  if (list.length === 0) return "";
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list.slice(0, -1).join(", ")}, and ${list[list.length - 1]}`;
}

async function loadSubjectStats() {
  if (!currentSubjectObj) return;
  try {
    const res = await fetch(`/api/resources?subject=${encodeURIComponent(currentSubjectObj.name)}&limit=200`);
    if (!res.ok) return;
    const data = await res.json();
    const items = data.items || [];
    const mediums = [...new Set(items.map((i) => i.medium).filter(Boolean))];
    const years = [...new Set(items.map((i) => i.year).filter(Boolean))].sort((a, b) => a - b);

    document.querySelector("#subjectCount").textContent = data.total ?? items.length;
    if (items.length >= (data.total ?? items.length)) {
      document.querySelector("#subjectMediums").textContent = mediums.length;
      document.querySelector("#subjectYears").textContent = years.length;
    }

    if (mediums.length) {
      const mediumText = formatList(mediums);
      const yearSpan =
        years.length >= 2
          ? ` (${years[0]}–${years[years.length - 1]})`
          : years.length === 1
          ? ` (${years[0]})`
          : "";
      document.querySelector("#subjectIntro").textContent =
        `Access ${currentSubjectObj.name} (${currentSubjectObj.code}) past papers, textbooks, teachers' guides and model papers available in ${mediumText} medium${yearSpan}.`;
    }
  } catch {}
}

async function renderSubjectResources() {
  if (!currentSubjectObj) return;
  const qs = new URLSearchParams({
    subject: currentSubjectObj.name,
    limit: "500",
    sort: "newest"
  });
  const term = search.value.trim();
  if (term) qs.set("q", term);
  if (activeType !== "All") qs.set("type", activeType);

  if (!grid.children.length) renderLoadingSkeleton(grid, 6);
  emptyState.hidden = true;

  try {
    const res = await fetch(`/api/resources?${qs.toString()}`);
    if (!res.ok) throw new Error("Failed to load subject materials.");
    const data = await res.json();
    const items = data.items || [];

    emptyState.hidden = items.length !== 0;
    grid.innerHTML = items.map((item, idx) => renderResourceCard(item, idx)).join("");
  } catch (err) {
    renderErrorState(grid, err.message);
  }
}

search.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(renderSubjectResources, 220);
});

document.querySelectorAll("[data-subject-type]").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    setSubjectType(link.dataset.subjectType);
    renderSubjectResources();
    const url = new URL(window.location.href);
    url.searchParams.set("type", link.dataset.subjectType);
    url.hash = "materials";
    window.history.pushState({}, "", url);
    document.querySelector("#materials").scrollIntoView({ behavior: "smooth" });
  });
});

(async () => {
  const meta = await loadMeta();
  buildTypeFilters(meta);

  currentSubjectObj =
    getSubjectByNameOrSlug(params.get("subject")) ||
    getSubjectByNameOrSlug(slugFromPath) ||
    (meta.subjects || [])[0] ||
    null;

  if (!currentSubjectObj) {
    renderErrorState(grid, "No subjects configured in database.");
    return;
  }

  document.title = `${currentSubjectObj.name} (${currentSubjectObj.code}) Past Papers | TechPath`;
  document.querySelector("#subjectTitle").textContent = `${currentSubjectObj.name} (${currentSubjectObj.code}) Past Papers`;
  document.querySelector("#materialsHeading").textContent = `${currentSubjectObj.code} materials`;
  document.querySelector("#subjectCodeLarge").textContent = currentSubjectObj.code;
  if (!document.querySelector("#subjectIntro").textContent.includes(`(${currentSubjectObj.code})`)) {
    document.querySelector("#subjectIntro").textContent =
      `Access ${currentSubjectObj.name} (${currentSubjectObj.code}) past papers, textbooks, teachers' guides and model papers in one focused collection.`;
  }

  const initialType = params.get("type");
  if (initialType) setSubjectType(initialType);

  loadSubjectStats();
  renderSubjectResources();
})();
