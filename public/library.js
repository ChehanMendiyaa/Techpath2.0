const {
  loadMeta,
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
const typeFilters = document.querySelector("#libraryTypeFilters");
const subjectFilter = document.querySelector("#librarySubjectFilter");
const mediumFilter = document.querySelector("#libraryMediumFilter");
const sortFilter = document.querySelector("#librarySortFilter");
const emptyState = document.querySelector("#libraryEmptyState");
const pagination = document.querySelector("#libraryPagination");

let activeType = "All";
let currentPage = 1;
const PAGE_LIMIT = 24;
let debounceTimer = null;

function buildFiltersFromMeta(meta) {
  // Type buttons
  const typeBtns = [`<button class="filter active" data-type="All">All</button>`].concat(
    (meta.types || []).map(
      (t) => `<button class="filter" data-type="${escapeHtml(t.name)}">${escapeHtml(t.label || t.name)}</button>`
    )
  );
  typeFilters.innerHTML = typeBtns.join("");
  typeFilters.querySelectorAll(".filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      typeFilters.querySelector(".filter.active")?.classList.remove("active");
      btn.classList.add("active");
      activeType = btn.dataset.type;
      renderLibrary(1);
    });
  });

  // Subject select
  subjectFilter.innerHTML =
    `<option value="All">All subjects</option>` +
    (meta.subjects || []).map((s) => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)}</option>`).join("");

  // Medium select
  mediumFilter.innerHTML =
    `<option value="All">All mediums</option>` +
    (meta.mediums || []).map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join("");

  // Stats
  document.querySelector("#libraryCount").textContent = meta.totalResources ?? 0;
  document.querySelector("#libraryMediums").textContent = (meta.activeMediums || []).length;
  document.querySelector("#librarySubjects").textContent = (meta.subjects || []).length;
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

  if (!grid.children.length) renderLoadingSkeleton(grid, 6);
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
  const pageUrl = (p) => (p <= 1 ? "/resources" : `/resources?page=${p}`);
  const prevHtml =
    page <= 1
      ? `<span class="page-btn disabled" aria-disabled="true">&#8592; Prev</span>`
      : `<a class="page-btn" href="${pageUrl(page - 1)}" data-page="${page - 1}">&#8592; Prev</a>`;
  const nextHtml =
    page >= totalPages
      ? `<span class="page-btn disabled" aria-disabled="true">Next &#8594;</span>`
      : `<a class="page-btn" href="${pageUrl(page + 1)}" data-page="${page + 1}">Next &#8594;</a>`;

  pagination.innerHTML = `
    ${prevHtml}
    <span class="page-indicator">Page <b>${escapeHtml(page)}</b> of <b>${escapeHtml(totalPages)}</b></span>
    ${nextHtml}`;

  pagination.querySelectorAll("a[data-page]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const next = Number(link.dataset.page);
      if (next >= 1 && next <= totalPages) {
        renderLibrary(next);
        document.querySelector("#library")?.scrollIntoView({ behavior: "smooth" });
      }
    });
  });
}

function setResourceType(type) {
  const filterButton = typeFilters.querySelector(`[data-type="${CSS.escape(type)}"]`);
  if (!filterButton) return;
  typeFilters.querySelector(".filter.active")?.classList.remove("active");
  filterButton.classList.add("active");
  activeType = type;
}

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
  setResourceType("All");
  renderLibrary(1);
});

(async () => {
  const meta = await loadMeta();
  buildFiltersFromMeta(meta);

  const urlParams = new URLSearchParams(window.location.search);
  const initialType = urlParams.get("type");
  const initialSubject = urlParams.get("subject");
  const initialQuery = urlParams.get("q");
  const initialPage = Math.max(1, parseInt(urlParams.get("page"), 10) || 1);
  if (initialQuery) search.value = initialQuery;
  if (initialSubject) subjectFilter.value = initialSubject;
  if (initialType) setResourceType(initialType);

  renderLibrary(initialPage);
})();
