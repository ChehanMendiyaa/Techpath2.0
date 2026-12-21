const {
  renderResourceCard,
  renderErrorState,
  renderLoadingSkeleton,
  addTilt,
  initCommonUI
} = window.TechPath;

initCommonUI();

const grid = document.querySelector("#resourceGrid");

async function loadHomepageData() {
  renderLoadingSkeleton(grid, 9);
  try {
    const [resResponse, metaResponse] = await Promise.all([
      fetch("/api/resources?limit=9&sort=newest"),
      fetch("/api/meta")
    ]);

    if (!resResponse.ok) throw new Error("Failed to load resources.");
    const resData = await resResponse.json();

    if (!resData.items.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><h3>No resources yet</h3><p>Check back soon or add resources from the Admin Panel.</p></div>`;
    } else {
      grid.innerHTML = resData.items.map((item, i) => renderResourceCard(item, i)).join("");
    }

    if (metaResponse.ok) {
      const meta = await metaResponse.json();
      const yearChip = document.querySelector("#heroYearRange");
      if (yearChip && meta.minYear && meta.maxYear) {
        yearChip.textContent = `${meta.minYear}—${meta.maxYear}`;
      }
    }
  } catch (err) {
    renderErrorState(grid, err.message);
  }
}

loadHomepageData();

document.querySelectorAll(".subject-card").forEach((card) => {
  card.addEventListener("click", () => {
    if (card.dataset.subject === "University & Degree") {
      window.location.href = "university.html";
    } else {
      window.location.href = `subject.html?subject=${encodeURIComponent(card.dataset.subject)}`;
    }
  });
});

if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
  document.querySelectorAll(".subject-card").forEach(addTilt);
}
