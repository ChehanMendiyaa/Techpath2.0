const {
  loadMeta,
  loadPublicSettings,
  escapeHtml,
  renderResourceCard,
  renderErrorState,
  renderLoadingSkeleton,
  addTilt,
  initCommonUI
} = window.TechPath;

const { observer } = initCommonUI();
const grid = document.querySelector("#resourceGrid");
const subjectGrid = document.querySelector("#subjectGrid");

async function loadHomepageData() {
  renderLoadingSkeleton(grid, 9);
  try {
    const [meta, settings, resResponse] = await Promise.all([
      loadMeta(),
      loadPublicSettings(),
      fetch("/api/resources?limit=9&sort=newest")
    ]);

    // Apply dynamic site content from MongoDB settings
    if (settings) {
      const eyebrow = document.querySelector("#heroEyebrow");
      if (eyebrow && settings.heroEyebrow) {
        eyebrow.innerHTML = `<span></span> ${escapeHtml(settings.heroEyebrow)}`;
      }
      const subtitle = document.querySelector("#heroSubtitle");
      if (subtitle && settings.heroSubtitle) subtitle.textContent = settings.heroSubtitle;

      const ticker = document.querySelector("#tickerTrack");
      if (ticker && Array.isArray(settings.tickerItems) && settings.tickerItems.length) {
        const chunk = settings.tickerItems
          .map((item) => `<span>${escapeHtml(item)}</span><b>&#10022;</b>`)
          .join("");
        ticker.innerHTML = chunk + chunk;
      }

      const stepsEl = document.querySelector("#studySteps");
      if (stepsEl && Array.isArray(settings.studySteps) && settings.studySteps.length) {
        stepsEl.innerHTML = settings.studySteps
          .map(
            (s) => `
          <article>
            <span>${escapeHtml(s.number)}</span>
            <div><h3>${escapeHtml(s.title)}</h3><p>${escapeHtml(s.description)}</p></div>
          </article>`
          )
          .join("");
      }

      const quoteEl = document.querySelector("#quoteBandText");
      if (quoteEl && (settings.quotePrefix || settings.quoteHighlight)) {
        quoteEl.innerHTML = `${escapeHtml(settings.quotePrefix || "")} <em>${escapeHtml(settings.quoteHighlight || "")}</em>`;
      }
    }

    // Dynamic subject cards from MongoDB
    if (subjectGrid) {
      const subjectCards = (meta.subjects || []).map((s) => {
        const titleHtml =
          s.displayLines && s.displayLines.length
            ? s.displayLines.map(escapeHtml).join("<br>")
            : escapeHtml(s.name);
        return `
          <button class="subject-card ${escapeHtml(s.colorClass || "coral")} reveal" data-subject-slug="${escapeHtml(s.slug)}">
            <span class="subject-icon">${escapeHtml(s.icon || "📘")}</span>
            <small>${escapeHtml(s.code)}</small>
            <h3>${titleHtml}</h3>
            <span class="card-arrow">&#8599;</span>
          </button>`;
      });

      if (!settings || settings.showUniversityCard !== false) {
        subjectCards.push(`
          <button class="subject-card pink reveal" data-href="/universities">
            <span class="subject-icon">&#127891;</span>
            <small>UNI</small>
            <h3>University &amp;<br>Degrees</h3>
            <span class="card-arrow">&#8599;</span>
          </button>`);
      }

      subjectGrid.innerHTML = subjectCards.join("");

      const supportsTilt = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
      subjectGrid.querySelectorAll(".subject-card").forEach((card) => {
        observer.observe(card);
        if (supportsTilt) addTilt(card);
        card.addEventListener("click", () => {
          if (card.dataset.href) window.location.href = card.dataset.href;
          else window.location.href = `/subjects/${encodeURIComponent(card.dataset.subjectSlug)}`;
        });
      });
    }

    // Dynamic year chip
    const yearChip = document.querySelector("#heroYearRange");
    if (yearChip && meta.minYear && meta.maxYear) {
      yearChip.textContent = `${meta.minYear}—${meta.maxYear}`;
    }

    // Dynamic resources
    if (!resResponse.ok) throw new Error("Failed to load resources.");
    const resData = await resResponse.json();
    if (!resData.items.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><h3>No resources yet</h3><p>Check back soon or add resources from the Admin Panel.</p></div>`;
    } else {
      grid.innerHTML = resData.items.map((item, i) => renderResourceCard(item, i)).join("");
    }
  } catch (err) {
    renderErrorState(grid, err.message);
  }
}

loadHomepageData();
