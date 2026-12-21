const {
  allowedTypes,
  escapeHtml,
  renderResourceCard,
  renderErrorState,
  renderLoadingSkeleton,
  initCommonUI
} = window.TechPath;

initCommonUI();

const grid = document.querySelector("#libraryGrid");
const resultCount = document.querySelector("#resultCount");
const search = document.querySelector("#librarySearch");
const subjectFilter = document.querySelector("#librarySubjectFilter");
const mediumFilter = document.querySelector("#libraryMediumFilter");
const sortFilter = document.querySelector("#librarySortFilter");
const emptyState = document.querySelector("#libraryEmptyState");
const pagination = document.querySelector("#libraryPagination");

let activeType = "All";
let currentPage = 1;
const PAGE_LIMIT = 24;
let debounceTimer = null;

async function loadMeta() {
  try {
    const res = await fetch("/api/meta");
    if (!res.ok) return;
    const meta = await res.json();
    document.querySelector("#libraryCount").textContent = meta.totalResources ?? 0;
    document.querySelector("#libraryMediums").textContent = (meta.activeMediums || []).length;
    document.querySelector("#librarySubjects").textContent = (meta.subjects || []).length;
  } catch {}
}

async function renderLibrary(page = 1) {
  currentPage = page;
  const params = new URLSearchParams({
    page: String(currentPage),
    limit: String(PAGE_LIMIT),
    sort: sortFilter ? sortFilter.value : "newest"
  });

  const term = search.value.trim();
  if (term) params.set("q", term);
  if (activeType !== "All") params.set("type", activeType);
  if (subjectFilter.value !== "All") params.set("subject", subjectFilter.value);
  if (mediumFilter.value !== "All") params.set("medium", mediumFilter.value);

  renderLoadingSkeleton(grid, 6);
  emptyState.hidden = true;

  try {
    const res = await fetch(`/api/resources?${params.toString()}`);
    if (!res.ok) throw new Error("Failed to load resources from server.");
    const data = await res.json();

    resultCount.textContent = data.total;
    emptyState.hidden = data.items.length !== 0;

    grid.innerHTML = data.items.map((item, idx) => renderResourceCard(item, idx)).join("");
    renderPagination(data.page, data.totalPages);
  } catch (err) {
    resultCount.textContent = "0";
    renderErrorState(grid, err.message);
    if (pagination) pagination.innerHTML = "";
  }
}

function renderPagination(page, totalPages) {
  if (!pagination) return;
  if (totalPages <= 1) {
    pagination.innerHTML = "";
    return;
  }
  pagination.innerHTML = `
    <button type="button" class="page-btn" ${page <= 1 ? "disabled" : ""} data-page="${page - 1}">&#8592; Prev</button>
    <span class="page-indicator">Page <b>${escapeHtml(page)}</b> of <b>${escapeHtml(totalPages)}</b></span>
    <button type="button" class="page-btn" ${page >= totalPages ? "disabled" : ""} data-page="${page + 1}">Next &#8594;</button>`;

  pagination.querySelectorAll("[data-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = Number(btn.dataset.page);
      if (next >= 1 && next <= totalPages) {
        renderLibrary(next);
        document.querySelector("#library")?.scrollIntoView({ behavior: "smooth" });
      }
    });
  });
}

function setResourceType(type, shouldRender = true) {
  const filterButton = document.querySelector(`[data-type="${CSS.escape(type)}"]`);
  if (!filterButton) return;
  document.querySelector(".filter.active")?.classList.remove("active");
  filterButton.classList.add("active");
  activeType = type;
  if (shouldRender) renderLibrary(1);
}

document.querySelectorAll(".filter").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelector(".filter.active")?.classList.remove("active");
    button.classList.add("active");
    activeType = button.dataset.type;
    renderLibrary(1);
  });
});

search.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => renderLibrary(1), 220);
});

[subjectFilter, mediumFilter, sortFilter].filter(Boolean).forEach((control) => {
  control.addEventListener("change", () => renderLibrary(1));
});

document.querySelector("#clearFilters").addEventListener("click", () => {
  search.value = "";
  subjectFilter.value = "All";
  mediumFilter.value = "All";
  if (sortFilter) sortFilter.value = "newest";
  setResourceType("All", false);
  renderLibrary(1);
});

const urlParams = new URLSearchParams(window.location.search);
const initialType = urlParams.get("type");
const initialSubject = urlParams.get("subject");
if (initialSubject) subjectFilter.value = initialSubject;
if (initialType && allowedTypes.includes(initialType)) {
  setResourceType(initialType, false);
}

loadMeta();
renderLibrary(1);
