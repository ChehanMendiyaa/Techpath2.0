// Shared helpers for TechPath public pages
window.TechPath = (function () {
  const subjectCodes = {
    "Engineering Technology": "ET",
    "Science for Technology": "SFT",
    "Information & Communication Technology": "ICT",
    "Bio Systems Technology": "BST",
    "Agricultural Science": "AGRI"
  };

  const typeClass = {
    "Past Paper": "paper",
    "Textbook": "book",
    "Teachers' Guide": "guide",
    "Model Paper": "model",
    "Question-wise Paper": "question",
    "Province Paper": "province",
    "Extra Notes": "notes"
  };

  const allowedTypes = [
    "All",
    "Past Paper",
    "Textbook",
    "Teachers' Guide",
    "Model Paper",
    "Question-wise Paper",
    "Province Paper",
    "Extra Notes"
  ];

  const subjectCode = (subject) => subjectCodes[subject] || "TECH";

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url, fallback = "#") {
    if (!url) return fallback;
    try {
      const u = new URL(url, window.location.origin);
      if (u.protocol === "https:" || u.protocol === "http:") return u.href;
    } catch {}
    return fallback;
  }

  function renderResourceCard(item, index = 0) {
    const cls = typeClass[item.type] || "paper";
    const code = subjectCode(item.subject);
    const delay = Math.min(index, 12) * 45;
    const href = item._id ? `/api/resources/${encodeURIComponent(item._id)}/open` : safeUrl(item.driveUrl);
    const clicksBadge =
      typeof item.clickCount === "number" && item.clickCount > 0
        ? `<span>${item.clickCount} views</span>`
        : "";

    return `
      <article class="resource-card" style="--delay:${delay}ms">
        <div class="resource-card-top">
          <span class="resource-type ${cls}">${escapeHtml(item.type)}</span>
          <span class="subject-code">${escapeHtml(code)}</span>
        </div>
        <div class="file-art ${cls}">
          <span>${escapeHtml(item.year || "")}</span>
          <b>${escapeHtml(code)}</b>
          <i></i>
        </div>
        <div class="resource-body">
          <p>${escapeHtml(item.subject)}</p>
          <h3>${escapeHtml(item.title)}</h3>
          <div class="resource-meta">
            <span>${escapeHtml(item.medium)}</span>
            <span>PDF / Drive</span>
            ${clicksBadge}
          </div>
        </div>
        <a class="drive-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
          Open in Google Drive <span>&#8599;</span>
        </a>
      </article>`;
  }

  function renderErrorState(container, message) {
    if (!container) return;
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <span>&#9888;</span>
        <h3>Unable to load content</h3>
        <p>${escapeHtml(message || "Please check your connection and try again.")}</p>
      </div>`;
  }

  function renderLoadingSkeleton(container, count = 6) {
    if (!container) return;
    container.innerHTML = Array.from({ length: count })
      .map(
        () => `
        <article class="resource-card skeleton-card" aria-hidden="true">
          <div class="skeleton-line short"></div>
          <div class="skeleton-box"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-line short"></div>
        </article>`
      )
      .join("");
  }

  function addTilt(element) {
    element.addEventListener("pointermove", (event) => {
      const box = element.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      element.style.setProperty("--tilt-x", `${y * -5}deg`);
      element.style.setProperty("--tilt-y", `${x * 6}deg`);
    });
    element.addEventListener("pointerleave", () => {
      element.style.removeProperty("--tilt-x");
      element.style.removeProperty("--tilt-y");
    });
  }

  function initCommonUI() {
    const yearEl = document.querySelector("#year");
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    const menuButton = document.querySelector(".menu-toggle");
    const nav = document.querySelector(".main-nav");
    if (menuButton && nav) {
      menuButton.addEventListener("click", () => {
        const open = nav.classList.toggle("open");
        menuButton.classList.toggle("open", open);
        menuButton.setAttribute("aria-expanded", String(open));
      });
      nav.querySelectorAll("a").forEach((link) =>
        link.addEventListener("click", () => {
          nav.classList.remove("open");
          menuButton.classList.remove("open");
          menuButton.setAttribute("aria-expanded", "false");
        })
      );
    }

    const progressBar = document.querySelector(".scroll-progress");
    const updateScrollEffects = () => {
      if (progressBar) {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        progressBar.style.transform = `scaleX(${scrollable > 0 ? window.scrollY / scrollable : 0})`;
      }
      document.body.classList.toggle("scrolled", window.scrollY > 24);
    };
    window.addEventListener("scroll", updateScrollEffects, { passive: true });
    updateScrollEffects();

    const cursorGlow = document.querySelector(".cursor-glow");
    if (cursorGlow && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      window.addEventListener(
        "pointermove",
        (event) => {
          cursorGlow.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
        },
        { passive: true }
      );
    }

    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.12 }
    );
    document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));

    // Apply public settings (notification banner + privacy notice)
    applyPublicSettings();

    return { observer };
  }

  async function applyPublicSettings() {
    try {
      const res = await fetch("/api/settings/public");
      if (!res.ok) return;
      const settings = await res.json();

      // Update notification banner on pages that include it
      const notif = document.querySelector("#notification");
      if (notif) {
        if (!settings.notificationEnabled || sessionStorage.getItem("tp_notif_dismissed") === "1") {
          notif.hidden = true;
        } else {
          const textEl = notif.querySelector(".notif-text");
          const linkEl = notif.querySelector(".notif-link");
          const closeBtn = notif.querySelector(".notif-close");
          if (textEl) textEl.textContent = settings.notificationText || "";
          if (linkEl) {
            linkEl.textContent = settings.notificationLinkText || "Join Now";
            linkEl.href = safeUrl(settings.notificationUrl);
          }
          if (closeBtn) {
            closeBtn.onclick = () => {
              notif.hidden = true;
              sessionStorage.setItem("tp_notif_dismissed", "1");
            };
          }
          notif.hidden = false;
        }
      }

      // Update Telegram floating button URL
      const tgBtn = document.querySelector(".telegram-toggle");
      if (tgBtn && settings.telegramUrl) {
        tgBtn.href = safeUrl(settings.telegramUrl);
      }

      // Privacy notice bar (shown once per browser unless dismissed)
      if (
        settings.ipLoggingEnabled &&
        settings.privacyNoticeEnabled &&
        !localStorage.getItem("tp_privacy_ack")
      ) {
        const bar = document.createElement("div");
        bar.className = "privacy-toast";
        bar.setAttribute("role", "status");
        bar.innerHTML = `
          <p>${escapeHtml(settings.privacyNoticeText)}</p>
          <button type="button" class="privacy-toast-btn">Got it</button>`;
        bar.querySelector("button").addEventListener("click", () => {
          localStorage.setItem("tp_privacy_ack", "1");
          bar.remove();
        });
        document.body.appendChild(bar);
      }
    } catch {
      // Fail silently if settings cannot be fetched
    }
  }

  return {
    subjectCodes,
    typeClass,
    allowedTypes,
    subjectCode,
    escapeHtml,
    safeUrl,
    renderResourceCard,
    renderErrorState,
    renderLoadingSkeleton,
    addTilt,
    initCommonUI
  };
})();
