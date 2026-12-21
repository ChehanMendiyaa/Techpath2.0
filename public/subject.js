const {
  subjectCodes,
  allowedTypes,
  subjectCode,
  renderResourceCard,
  renderErrorState,
  renderLoadingSkeleton,
  initCommonUI
} = window.TechPath;

initCommonUI();

const params = new URLSearchParams(window.location.search);
const requestedSubject = params.get("subject");
const validSubjects = Object.keys(subjectCodes);
const currentSubject = validSubjects.includes(requestedSubject) ? requestedSubject : validSubjects[0];
let activeType = "All";
let debounceTimer = null;

const grid = document.querySelector("#subjectResourceGrid");
const emptyState = document.querySelector("#subjectEmptyState");
const search = document.querySelector("#subjectSearch");

document.title = `${currentSubject} Materials | TechPath`;
document.querySelector("#subjectTitle").textContent = currentSubject;
document.querySelector("#materialsHeading").textContent = `${subjectCode(currentSubject)} materials`;
document.querySelector("#subjectCodeLarge").textContent = subjectCode(currentSubject);
document.querySelector("#subjectIntro").textContent =
  `Find ${currentSubject} past papers, textbooks, teachers' guides and model papers in one focused page.`;

async function loadSubjectStats() {
  try {
    const res = await fetch(`/api/resources?subject=${encodeURIComponent(currentSubject)}&limit=200`);
    if (!res.ok) return;
    const data = await res.json();
    const items = data.items || [];
    document.querySelector("#subjectCount").textContent = data.total ?? items.length;
    document.querySelector("#subjectMediums").textContent = new Set(items.map((i) => i.medium)).size;
    document.querySelector("#subjectYears").textContent = new Set(items.map((i) => i.year).filter(Boolean)).size;
  } catch {}
}

async function renderSubjectResources() {
  const qs = new URLSearchParams({
    subject: currentSubject,
    limit: "120",
    sort: "newest"
  });
  const term = search.value.trim();
  if (term) qs.set("q", term);
  if (activeType !== "All") qs.set("type", activeType);

  renderLoadingSkeleton(grid, 6);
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

function setSubjectType(type) {
  const filterButton = document.querySelector(`[data-type="${CSS.escape(type)}"]`);
  if (!filterButton) return;
  document.querySelector(".filter.active")?.classList.remove("active");
  filterButton.classList.add("active");
  activeType = type;
  renderSubjectResources();
}

document.querySelectorAll(".filter").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelector(".filter.active")?.classList.remove("active");
    button.classList.add("active");
    activeType = button.dataset.type;
    renderSubjectResources();
  });
});

search.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(renderSubjectResources, 220);
});

document.querySelectorAll("[data-subject-type]").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    setSubjectType(link.dataset.subjectType);
    const url = new URL(window.location.href);
    url.searchParams.set("subject", currentSubject);
    url.searchParams.set("type", link.dataset.subjectType);
    url.hash = "materials";
    window.history.pushState({}, "", url);
    document.querySelector("#materials").scrollIntoView({ behavior: "smooth" });
  });
});

loadSubjectStats();
const initialType = params.get("type");
if (initialType && allowedTypes.includes(initialType)) {
  setSubjectType(initialType);
} else {
  renderSubjectResources();
}
