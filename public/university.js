const { escapeHtml, safeUrl, addTilt, initCommonUI } = window.TechPath;
const { observer } = initCommonUI();

const params = new URLSearchParams(window.location.search);
const pathMatch = window.location.pathname.match(/^\/universities\/([^/]+)\/?$/i);
const codeFromPath = pathMatch ? decodeURIComponent(pathMatch[1]) : "";
const selectedUniCode = params.get("uni") || codeFromPath;

const listView = document.querySelector("#listView");
const detailView = document.querySelector("#detailView");

async function loadUniversityDetail(code) {
  listView.hidden = true;
  detailView.hidden = false;

  try {
    const res = await fetch(`/api/universities/${encodeURIComponent(code)}`);
    if (!res.ok) {
      return loadUniversityList();
    }
    const { item: uni } = await res.json();

    document.title = `${uni.name} | TechPath`;
    document.querySelector("#uniName").textContent = uni.name;
    document.querySelector("#uniIntro").textContent = uni.intro || "";
    document.querySelector("#uniCourseCount").textContent = (uni.courses || []).length;
    document.querySelector("#uniLogo").textContent = uni.logo || "🎓";
    document.querySelector("#uniCode").textContent = uni.shortName;

    const websiteLink = document.querySelector("#uniWebsite");
    if (uni.websiteUrl) {
      websiteLink.href = safeUrl(uni.websiteUrl);
      websiteLink.hidden = false;
    } else {
      websiteLink.hidden = true;
    }

    const logoBadge = document.querySelector("#uniLogoBadge");
    logoBadge.className = `subject-badge reveal ${uni.colorClass || "coral"}`;

    const courseGrid = document.querySelector("#courseGrid");
    courseGrid.innerHTML = (uni.courses || [])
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
        <a class="drive-link" href="${escapeHtml(safeUrl(course.driveUrl))}" target="_blank" rel="noopener noreferrer">
          Open Syllabus Link <span>&#8599;</span>
        </a>
      </article>`
      )
      .join("");

    document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
  } catch (err) {
    document.querySelector("#courseGrid").innerHTML =
      `<div class="empty-state" style="grid-column:1/-1;"><h3>Failed to load university</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

async function loadUniversityList() {
  listView.hidden = false;
  detailView.hidden = true;
  document.title = "Universities & Degrees | TechPath";

  const universityGrid = document.querySelector("#universityGrid");
  universityGrid.innerHTML = `<p style="color:#666;">Loading universities...</p>`;

  try {
    const res = await fetch("/api/universities");
    if (!res.ok) throw new Error("Failed to load universities.");
    const data = await res.json();

    document.querySelector("#totalUnisCount").textContent = data.total ?? data.items.length;
    document.querySelector("#totalCoursesCount").textContent = data.totalCourses ?? 0;

    universityGrid.innerHTML = (data.items || [])
      .map(
        (uni) => `
      <button class="subject-card ${escapeHtml(uni.colorClass || "coral")} reveal" data-uni="${escapeHtml(uni.code)}">
        <span class="subject-icon">${escapeHtml(uni.logo || "🎓")}</span>
        <small>${escapeHtml(uni.shortName)}</small>
        <h3>${escapeHtml(uni.name)}</h3>
        <span class="card-arrow">&#8599;</span>
      </button>`
      )
      .join("");

    document.querySelectorAll("[data-uni]").forEach((card) => {
      card.addEventListener("click", () => {
        window.location.href = `/universities/${encodeURIComponent(card.dataset.uni)}`;
      });
    });

    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      document.querySelectorAll("[data-uni]").forEach(addTilt);
    }

    document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
  } catch (err) {
    universityGrid.innerHTML =
      `<div class="empty-state" style="grid-column:1/-1;"><h3>Failed to load universities</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

if (selectedUniCode) {
  loadUniversityDetail(selectedUniCode);
} else {
  loadUniversityList();
}
