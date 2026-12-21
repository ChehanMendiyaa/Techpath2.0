(() => {
  let SUBJECTS = [];
  let TYPES = [];
  let MEDIUMS = [];
  const COLOR_CLASSES = ["coral", "violet", "yellow", "mint", "sky", "pink", "gray"];

  async function loadCatalogMeta() {
    try {
      const meta = await api("/api/meta");
      SUBJECTS = (meta.subjects || []).map((s) => s.name);
      TYPES = (meta.types || []).map((t) => t.name);
      MEDIUMS = meta.mediums || [];

      $("#matSubject").innerHTML =
        `<option value="All">All subjects</option>` +
        SUBJECTS.map((s) => `<option>${escapeHtml(s)}</option>`).join("");
      $("#matType").innerHTML =
        `<option value="All">All types</option>` +
        TYPES.map((t) => `<option>${escapeHtml(t)}</option>`).join("");
      $("#matMedium").innerHTML =
        `<option value="All">All mediums</option>` +
        MEDIUMS.map((m) => `<option>${escapeHtml(m)}</option>`).join("");
    } catch {}
  }

  let currentUser = null;
  let activeTab = "";
  let trafficPage = 1;
  let matPage = 1;
  let cachedMaterials = [];
  let cachedUniversities = [];
  let cachedUsers = [];

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  function escapeHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtDate(d) {
    if (!d) return "—";
    try {
      return new Date(d).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
      return String(d);
    }
  }

  function toast(msg, type = "info") {
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = msg;
    $("#toastStack").appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options
    });
    const isJson = (res.headers.get("content-type") || "").includes("application/json");
    const data = isJson ? await res.json() : null;
    if (!res.ok) {
      if (res.status === 401 && !url.includes("/api/auth/login")) {
        showLogin();
      }
      throw new Error(data?.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function openModal(title, html) {
    $("#modalTitle").textContent = title;
    $("#modalBody").innerHTML = html;
    $("#modalBackdrop").hidden = false;
  }

  function closeModal() {
    $("#modalBackdrop").hidden = true;
    $("#modalBody").innerHTML = "";
  }

  $("#modalClose").addEventListener("click", closeModal);
  $("#modalBackdrop").addEventListener("click", (e) => {
    if (e.target === $("#modalBackdrop")) closeModal();
  });

  // Mobile sidebar
  function openSidebar() {
    $("#sidebar").classList.add("open");
    $("#sidebarBackdrop").hidden = false;
  }
  function closeSidebar() {
    $("#sidebar").classList.remove("open");
    $("#sidebarBackdrop").hidden = true;
  }
  $("#mobileMenuBtn").addEventListener("click", openSidebar);
  $("#sidebarClose").addEventListener("click", closeSidebar);
  $("#sidebarBackdrop").addEventListener("click", closeSidebar);

  // ==================== AUTH ====================
  function showLogin() {
    currentUser = null;
    $("#loginView").hidden = false;
    $("#appView").hidden = true;
  }

  function showApp(user) {
    currentUser = user;
    $("#loginView").hidden = true;
    $("#appView").hidden = false;
    $("#userName").textContent = user.name;
    $("#userAvatar").textContent = (user.name || "U")[0].toUpperCase();
    const badge = $("#userRoleBadge");
    badge.textContent = user.role.toUpperCase();
    badge.className = `role-badge ${user.role}`;

    // Show/hide nav items by role
    $$(".side-nav .nav-item").forEach((btn) => {
      const req = btn.dataset.role;
      const allowed = req === "any" || req === user.role;
      btn.hidden = !allowed;
    });

    switchTab(user.role === "admin" ? "overview" : "materials");
    loadCatalogMeta();
    api("/api/settings/public")
      .then((s) => { $("#maintBadge").hidden = !s.maintenanceEnabled; })
      .catch(() => {});
  }

  async function checkSession() {
    try {
      const { user } = await api("/api/auth/me");
      showApp(user);
    } catch {
      showLogin();
    }
  }

  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = $("#loginError");
    errBox.hidden = true;
    const btn = $("#loginSubmitBtn");
    btn.disabled = true;
    btn.textContent = "Signing in...";
    try {
      const { user } = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: $("#loginEmail").value.trim(),
          password: $("#loginPassword").value
        })
      });
      $("#loginPassword").value = "";
      showApp(user);
      toast(`Welcome back, ${user.name}!`, "success");
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = "Sign in →";
    }
  });

  $("#logoutBtn").addEventListener("click", async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {}
    showLogin();
  });

  // ==================== TABS ====================
  const TAB_TITLES = {
    overview: "Overview",
    traffic: "Traffic & Visitor IPs",
    "uploader-home": "Uploader Dashboard",
    materials: "Study Materials",
    universities: "Universities & Degrees",
    users: "User Management",
    settings: "Site & Privacy Settings",
    account: "My Account"
  };

  function switchTab(tab) {
    activeTab = tab;
    closeSidebar();
    $("#pageTitle").textContent = TAB_TITLES[tab] || tab;
    $$(".side-nav .nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    $$(".tab-panel").forEach((p) => (p.hidden = p.id !== `tab-${tab}`));

    if (tab === "overview") loadOverview();
    else if (tab === "traffic") {
      loadTrafficLogs(1);
    } else if (tab === "uploader-home") loadUploaderHome();
    else if (tab === "materials") loadMaterials(1);
    else if (tab === "universities") loadUniversities();
    else if (tab === "users") loadUsers();
    else if (tab === "settings") loadSettings();
  }

  $$(".side-nav .nav-item").forEach((btn) =>
    btn.addEventListener("click", () => switchTab(btn.dataset.tab))
  );

  $("#quickAddMaterialBtn").addEventListener("click", () => openMaterialModal());
  $("#uploaderAddBtn").addEventListener("click", () => openMaterialModal());
  $("#addMaterialBtn").addEventListener("click", () => openMaterialModal());

  // ==================== OVERVIEW ====================
  async function loadOverview() {
    try {
      const data = await api("/api/admin/overview");
      const { totals, traffic, topResources } = data;

      $("#overviewKpis").innerHTML = [
        { label: "Page Views (Today)", value: traffic.viewsToday, sub: `${traffic.views7d} in 7d • ${traffic.views30d} in 30d`, cls: "accent-coral" },
        { label: "Unique IPs (Today)", value: traffic.uniqueIpsToday, sub: `${traffic.uniqueIps7d} in 7d • ${traffic.uniqueIps30d} in 30d`, cls: "accent-purple" },
        { label: "Study Materials", value: totals.resources, sub: `${totals.publishedResources} published`, cls: "accent-yellow" },
        { label: "Material Clicks", value: totals.resourceClicks, sub: "Tracked Drive opens", cls: "accent-mint" },
        { label: "Universities", value: totals.universities, sub: `${totals.courses} degree courses`, cls: "" },
        { label: "Users", value: totals.users, sub: "Admins & uploaders", cls: "" }
      ]
        .map(
          (k) => `
        <div class="kpi-card ${k.cls}">
          <div class="kpi-label">${escapeHtml(k.label)}</div>
          <div class="kpi-value">${escapeHtml(k.value)}</div>
          <div class="kpi-sub">${escapeHtml(k.sub)}</div>
        </div>`
        )
        .join("");

      // 14-day chart
      const series = traffic.dailySeries || [];
      const maxViews = Math.max(1, ...series.map((s) => s.views));
      $("#dailyChart").innerHTML = series.length
        ? series
            .map((s) => {
              const pct = Math.max(4, Math.round((s.views / maxViews) * 100));
              const shortDate = s.date.slice(5);
              return `
                <div class="bar-col" title="${escapeHtml(s.date)}: ${s.views} views, ${s.uniqueVisitors} unique IPs">
                  <span class="bar-val">${s.views}</span>
                  <div class="bar-fill" style="height:${pct}%"></div>
                  <span class="bar-label">${escapeHtml(shortDate)}</span>
                </div>`;
            })
            .join("")
        : `<p class="muted">No page views recorded yet.</p>`;

      // Breakdowns
      const renderBreakdown = (title, rows) => {
        const total = Math.max(1, rows.reduce((a, r) => a + r.count, 0));
        return `
          <div class="breakdown-list">
            <h4>${escapeHtml(title)}</h4>
            ${
              rows.length
                ? rows
                    .map(
                      (r) => `
                <div class="bd-row">
                  <div class="bd-row-top"><span>${escapeHtml(r.label)}</span><span>${r.count}</span></div>
                  <div class="bd-track"><div class="bd-bar" style="width:${Math.round((r.count / total) * 100)}%"></div></div>
                </div>`
                    )
                    .join("")
                : `<p class="muted sm-text">No data yet</p>`
            }
          </div>`;
      };
      $("#breakdownWrap").innerHTML =
        renderBreakdown("Devices", traffic.deviceBreakdown || []) +
        renderBreakdown("Browsers", traffic.browserBreakdown || []);

      // Top Pages
      $("#topPagesTable").innerHTML = `
        <thead><tr><th>Path</th><th>Views</th><th>Unique IPs</th></tr></thead>
        <tbody>${
          (traffic.topPages || []).length
            ? traffic.topPages
                .map((p) => `<tr><td class="truncate">${escapeHtml(p.path)}</td><td><b>${p.views}</b></td><td>${p.uniqueVisitors}</td></tr>`)
                .join("")
            : `<tr><td colspan="3" class="muted">No page views yet.</td></tr>`
        }</tbody>`;

      // Top Resources
      $("#topResourcesTable").innerHTML = `
        <thead><tr><th>Title</th><th>Subject</th><th>Clicks</th></tr></thead>
        <tbody>${
          (topResources || []).length
            ? topResources
                .map((r) => `<tr><td class="truncate" title="${escapeHtml(r.title)}">${escapeHtml(r.title)}</td><td>${escapeHtml(r.type)}</td><td><b>${r.clickCount || 0}</b></td></tr>`)
                .join("")
            : `<tr><td colspan="3" class="muted">No resources yet.</td></tr>`
        }</tbody>`;

      // Top IPs
      $("#topIpsTable").innerHTML = `
        <thead><tr><th>IP Address</th><th>Location</th><th>Device</th><th>Hits</th><th>Last Seen</th></tr></thead>
        <tbody>${
          (traffic.topIps || []).length
            ? traffic.topIps
                .map(
                  (t) => `
              <tr>
                <td><span class="ip-pill">${escapeHtml(t.ip)}</span></td>
                <td>${escapeHtml([t.city, t.country].filter(Boolean).join(", ") || "—")}</td>
                <td>${escapeHtml(t.device || "—")}</td>
                <td><b>${t.hits}</b></td>
                <td>${escapeHtml(fmtDate(t.lastSeen))}</td>
              </tr>`
                )
                .join("")
            : `<tr><td colspan="5" class="muted">No visitor IPs recorded yet.</td></tr>`
        }</tbody>`;

      // Top Countries
      $("#topCountriesTable").innerHTML = `
        <thead><tr><th>Country</th><th>Hits</th><th>Unique IPs</th></tr></thead>
        <tbody>${
          (traffic.topCountries || []).length
            ? traffic.topCountries
                .map((c) => `<tr><td>${escapeHtml(c.country)}</td><td><b>${c.hits}</b></td><td>${c.uniqueIps}</td></tr>`)
                .join("")
            : `<tr><td colspan="3" class="muted">Enable Geo Lookup in Settings or place behind Cloudflare to see countries.</td></tr>`
        }</tbody>`;
    } catch (err) {
      toast(err.message, "error");
    }
  }
  $("#refreshOverviewBtn").addEventListener("click", loadOverview);

  // ==================== TRAFFIC & IPS ====================
  $$(".subtab").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$(".subtab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const sub = btn.dataset.subtab;
      $("#trafficLogsView").hidden = sub !== "logs";
      $("#trafficIpsView").hidden = sub !== "ips";
      if (sub === "logs") loadTrafficLogs(1);
      else loadUniqueIps();
    });
  });

  async function loadTrafficLogs(page = 1) {
    trafficPage = page;
    const qs = new URLSearchParams({
      page: String(page),
      limit: "40",
      ip: $("#tfIp").value.trim(),
      path: $("#tfPath").value.trim(),
      eventType: $("#tfEvent").value,
      device: $("#tfDevice").value,
      from: $("#tfFrom").value,
      to: $("#tfTo").value,
      excludeBots: String($("#tfExcludeBots").checked)
    });
    try {
      const data = await api(`/api/admin/traffic?${qs.toString()}`);
      $("#trafficTotal").textContent = data.total;
      $("#trafficTable").innerHTML = `
        <thead>
          <tr><th>Time</th><th>IP Address</th><th>Event</th><th>Path / Resource</th><th>Device / Browser</th><th>Location</th><th>Referrer</th></tr>
        </thead>
        <tbody>${
          data.items.length
            ? data.items
                .map((l) => {
                  const target = l.resourceTitle ? `${l.resourceTitle}` : `${l.path}${l.query ? "?" + l.query : ""}`;
                  const badgeCls = l.eventType === "resource_click" ? "purple" : "green";
                  const loc = [l.city, l.country].filter(Boolean).join(", ") || "—";
                  return `
                    <tr>
                      <td style="white-space:nowrap;">${escapeHtml(fmtDate(l.createdAt))}</td>
                      <td><span class="ip-pill">${escapeHtml(l.ip)}</span></td>
                      <td><span class="badge ${badgeCls}">${escapeHtml(l.eventType === "resource_click" ? "Click" : "View")}</span></td>
                      <td class="truncate" title="${escapeHtml(target)}">${escapeHtml(target)}</td>
                      <td style="white-space:nowrap;">${escapeHtml(l.device)} • ${escapeHtml(l.browser)} (${escapeHtml(l.os)})</td>
                      <td>${escapeHtml(loc)}</td>
                      <td class="truncate" title="${escapeHtml(l.referrer)}">${escapeHtml(l.referrer || "Direct")}</td>
                    </tr>`;
                })
                .join("")
            : `<tr><td colspan="7" class="muted">No traffic records match your filters.</td></tr>`
        }</tbody>`;

      $("#trafficPagination").innerHTML = `
        <span>Page ${data.page} of ${data.totalPages} (${data.total} total)</span>
        <div class="row-actions">
          <button type="button" class="btn secondary sm" ${data.page <= 1 ? "disabled" : ""} id="tfPrev">Prev</button>
          <button type="button" class="btn secondary sm" ${data.page >= data.totalPages ? "disabled" : ""} id="tfNext">Next</button>
        </div>`;
      $("#tfPrev")?.addEventListener("click", () => loadTrafficLogs(trafficPage - 1));
      $("#tfNext")?.addEventListener("click", () => loadTrafficLogs(trafficPage + 1));
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function loadUniqueIps() {
    const qs = new URLSearchParams({
      q: $("#ipSearch").value.trim(),
      days: $("#ipDays").value
    });
    try {
      const data = await api(`/api/admin/traffic/ips?${qs.toString()}`);
      $("#uniqueIpsTable").innerHTML = `
        <thead>
          <tr><th>IP Address</th><th>Hits</th><th>Views / Clicks</th><th>Pages</th><th>Location / ISP</th><th>Device</th><th>First Seen</th><th>Last Seen</th></tr>
        </thead>
        <tbody>${
          data.items.length
            ? data.items
                .map(
                  (x) => `
              <tr>
                <td><span class="ip-pill">${escapeHtml(x.ip)}</span></td>
                <td><b>${x.hits}</b></td>
                <td>${x.pageviews} / ${x.clicks}</td>
                <td class="truncate" title="${escapeHtml((x.samplePages || []).join(", "))}">${x.uniquePagesCount} (${escapeHtml((x.samplePages || []).slice(0, 2).join(", "))})</td>
                <td>${escapeHtml([x.city, x.country].filter(Boolean).join(", ") || "—")}${x.isp ? `<br><span class="muted sm-text">${escapeHtml(x.isp)}</span>` : ""}</td>
                <td>${escapeHtml(x.device)} • ${escapeHtml(x.browser)}</td>
                <td style="white-space:nowrap;">${escapeHtml(fmtDate(x.firstSeen))}</td>
                <td style="white-space:nowrap;">${escapeHtml(fmtDate(x.lastSeen))}</td>
              </tr>`
                )
                .join("")
            : `<tr><td colspan="8" class="muted">No visitor IPs recorded for this period.</td></tr>`
        }</tbody>`;
    } catch (err) {
      toast(err.message, "error");
    }
  }

  $("#tfApplyBtn").addEventListener("click", () => loadTrafficLogs(1));
  $("#trafficRefreshBtn").addEventListener("click", () => loadTrafficLogs(trafficPage));
  $("#ipApplyBtn").addEventListener("click", loadUniqueIps);
  $("#clearOldTrafficBtn").addEventListener("click", async () => {
    if (!confirm("Delete all traffic & IP logs older than 30 days?")) return;
    try {
      const { deletedCount } = await api("/api/admin/traffic?olderThanDays=30", { method: "DELETE" });
      toast(`Deleted ${deletedCount} old log entries.`, "success");
      loadTrafficLogs(1);
    } catch (err) {
      toast(err.message, "error");
    }
  });

  // ==================== UPLOADER HOME ====================
  async function loadUploaderHome() {
    try {
      const data = await api("/api/materials/stats");
      $("#uploaderKpis").innerHTML = `
        <div class="kpi-card accent-purple"><div class="kpi-label">My Uploads</div><div class="kpi-value">${data.myUploads}</div></div>
        <div class="kpi-card accent-yellow"><div class="kpi-label">Total Library</div><div class="kpi-value">${data.totalResources}</div></div>
        <div class="kpi-card accent-mint"><div class="kpi-label">Total Material Clicks</div><div class="kpi-value">${data.totalClicks}</div></div>`;
      $("#uploaderRecentTable").innerHTML = `
        <thead><tr><th>Title</th><th>Subject</th><th>Type</th><th>Year</th><th>Medium</th><th>Clicks</th></tr></thead>
        <tbody>${
          (data.recentMine || []).length
            ? data.recentMine
                .map(
                  (r) => `
              <tr>
                <td>${escapeHtml(r.title)}</td>
                <td>${escapeHtml(r.subject)}</td>
                <td>${escapeHtml(r.type)}</td>
                <td>${escapeHtml(r.year || "—")}</td>
                <td>${escapeHtml(r.medium)}</td>
                <td><b>${r.clickCount || 0}</b></td>
              </tr>`
                )
                .join("")
            : `<tr><td colspan="6" class="muted">You haven't uploaded any materials yet. Click "+ Upload Material" to begin!</td></tr>`
        }</tbody>`;
    } catch (err) {
      toast(err.message, "error");
    }
  }

  // ==================== MATERIALS CRUD ====================
  async function loadMaterials(page = 1) {
    matPage = page;
    const qs = new URLSearchParams({
      page: String(page),
      limit: "25",
      q: $("#matSearch").value.trim(),
      subject: $("#matSubject").value,
      type: $("#matType").value,
      medium: $("#matMedium").value,
      mine: $("#matMine").checked ? "1" : ""
    });
    try {
      const data = await api(`/api/materials?${qs.toString()}`);
      cachedMaterials = data.items || [];
      $("#matTotal").textContent = data.total;

      $("#materialsTable").innerHTML = `
        <thead>
          <tr><th>Title</th><th>Subject</th><th>Type</th><th>Year</th><th>Medium</th><th>Clicks</th><th>By</th><th>Actions</th></tr>
        </thead>
        <tbody>${
          cachedMaterials.length
            ? cachedMaterials
                .map((r) => {
                  const canEdit =
                    currentUser.role === "admin" ||
                    (r.createdBy && String(r.createdBy._id || r.createdBy) === String(currentUser.id));
                  return `
                    <tr>
                      <td class="truncate" title="${escapeHtml(r.title)}">
                        <a href="${escapeHtml(r.driveUrl)}" target="_blank" rel="noopener noreferrer" class="link-ext">${escapeHtml(r.title)}</a>
                        ${r.isPublished === false ? `<span class="badge gray">Hidden</span>` : ""}
                      </td>
                      <td>${escapeHtml(r.subject)}</td>
                      <td><span class="badge yellow">${escapeHtml(r.type)}</span></td>
                      <td>${escapeHtml(r.year || "—")}</td>
                      <td>${escapeHtml(r.medium)}</td>
                      <td><b>${r.clickCount || 0}</b></td>
                      <td>${escapeHtml(r.createdBy?.name || "System")}</td>
                      <td class="row-actions">
                        ${
                          canEdit
                            ? `<button class="btn secondary sm" data-edit-mat="${escapeHtml(r._id)}">Edit</button>
                               <button class="btn danger sm" data-del-mat="${escapeHtml(r._id)}">Delete</button>`
                            : `<span class="muted sm-text">Read-only</span>`
                        }
                      </td>
                    </tr>`;
                })
                .join("")
            : `<tr><td colspan="8" class="muted">No study materials found.</td></tr>`
        }</tbody>`;

      $$("[data-edit-mat]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const item = cachedMaterials.find((x) => x._id === btn.dataset.editMat);
          if (item) openMaterialModal(item);
        })
      );
      $$("[data-del-mat]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          if (!confirm("Delete this study material permanently?")) return;
          try {
            await api(`/api/materials/${btn.dataset.delMat}`, { method: "DELETE" });
            toast("Material deleted.", "success");
            loadMaterials(matPage);
          } catch (err) {
            toast(err.message, "error");
          }
        })
      );

      $("#materialsPagination").innerHTML = `
        <span>Page ${data.page} of ${data.totalPages} (${data.total} total)</span>
        <div class="row-actions">
          <button type="button" class="btn secondary sm" ${data.page <= 1 ? "disabled" : ""} id="matPrev">Prev</button>
          <button type="button" class="btn secondary sm" ${data.page >= data.totalPages ? "disabled" : ""} id="matNext">Next</button>
        </div>`;
      $("#matPrev")?.addEventListener("click", () => loadMaterials(matPage - 1));
      $("#matNext")?.addEventListener("click", () => loadMaterials(matPage + 1));
    } catch (err) {
      toast(err.message, "error");
    }
  }

  let matDebounce = null;
  $("#matSearch").addEventListener("input", () => {
    clearTimeout(matDebounce);
    matDebounce = setTimeout(() => loadMaterials(1), 220);
  });
  ["#matSubject", "#matType", "#matMedium", "#matMine"].forEach((s) =>
    $(s).addEventListener("change", () => loadMaterials(1))
  );

  function openMaterialModal(item = null) {
    const isEdit = Boolean(item);
    openModal(
      isEdit ? "Edit Study Material" : "Upload Study Material",
      `<form id="materialForm">
        <label class="field">
          <span>Title *</span>
          <input type="text" id="mfTitle" required value="${escapeHtml(item?.title || "")}" placeholder="e.g. 2025 A/L ICT Past Paper">
        </label>
        <div class="form-grid two">
          <label class="field">
            <span>Subject *</span>
            <select id="mfSubject">${SUBJECTS.map((s) => `<option ${item?.subject === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}</select>
          </label>
          <label class="field">
            <span>Resource Type *</span>
            <select id="mfType">${TYPES.map((t) => `<option ${item?.type === t ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}</select>
          </label>
        </div>
        <div class="form-grid two">
          <label class="field">
            <span>Medium *</span>
            <select id="mfMedium">${MEDIUMS.map((m) => `<option ${item?.medium === m ? "selected" : ""}>${escapeHtml(m)}</option>`).join("")}</select>
          </label>
          <label class="field">
            <span>Year</span>
            <input type="number" id="mfYear" min="1990" max="2100" value="${escapeHtml(item?.year || new Date().getFullYear())}">
          </label>
        </div>
        <label class="field">
          <span>Google Drive URL *</span>
          <input type="url" id="mfUrl" required value="${escapeHtml(item?.driveUrl || "")}" placeholder="https://drive.google.com/file/d/...">
        </label>
        <label class="field">
          <span>Description (optional)</span>
          <textarea id="mfDesc" rows="2">${escapeHtml(item?.description || "")}</textarea>
        </label>
        ${
          currentUser.role === "admin"
            ? `<label class="checkbox-inline"><input type="checkbox" id="mfPublished" ${item?.isPublished !== false ? "checked" : ""}> Published (visible on website)</label>`
            : ""
        }
        <div class="form-actions">
          <button type="button" class="btn secondary" id="mfCancel">Cancel</button>
          <button type="submit" class="btn primary">${isEdit ? "Save Changes" : "Add Material"}</button>
        </div>
      </form>`
    );

    $("#mfCancel").addEventListener("click", closeModal);
    $("#materialForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = {
        title: $("#mfTitle").value.trim(),
        subject: $("#mfSubject").value,
        type: $("#mfType").value,
        medium: $("#mfMedium").value,
        year: $("#mfYear").value ? Number($("#mfYear").value) : null,
        driveUrl: $("#mfUrl").value.trim(),
        description: $("#mfDesc").value.trim()
      };
      if (currentUser.role === "admin") {
        payload.isPublished = $("#mfPublished").checked;
      }
      try {
        if (isEdit) {
          await api(`/api/materials/${item._id}`, { method: "PUT", body: JSON.stringify(payload) });
          toast("Material updated!", "success");
        } else {
          await api("/api/materials", { method: "POST", body: JSON.stringify(payload) });
          toast("Material uploaded!", "success");
        }
        closeModal();
        if (activeTab === "materials") loadMaterials(isEdit ? matPage : 1);
        else if (activeTab === "uploader-home") loadUploaderHome();
        else if (activeTab === "overview") loadOverview();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  // ==================== UNIVERSITIES CRUD ====================
  async function loadUniversities() {
    try {
      const data = await api("/api/manage/universities");
      cachedUniversities = data.items || [];
      $("#universitiesTable").innerHTML = `
        <thead><tr><th>Code</th><th>University</th><th>Courses</th><th>Color</th><th>Website</th><th>Actions</th></tr></thead>
        <tbody>${
          cachedUniversities.length
            ? cachedUniversities
                .map(
                  (u) => `
              <tr>
                <td><span class="badge purple">${escapeHtml(u.shortName)}</span></td>
                <td>${escapeHtml(u.logo)} ${escapeHtml(u.name)}</td>
                <td>${(u.courses || []).length} courses</td>
                <td>${escapeHtml(u.colorClass)}</td>
                <td>${u.websiteUrl ? `<a class="link-ext" href="${escapeHtml(u.websiteUrl)}" target="_blank" rel="noopener noreferrer">Link</a>` : "—"}</td>
                <td class="row-actions">
                  <button class="btn secondary sm" data-edit-uni="${escapeHtml(u._id)}">Edit</button>
                  <button class="btn danger sm" data-del-uni="${escapeHtml(u._id)}">Delete</button>
                </td>
              </tr>`
                )
                .join("")
            : `<tr><td colspan="6" class="muted">No universities found.</td></tr>`
        }</tbody>`;

      $$("[data-edit-uni]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const u = cachedUniversities.find((x) => x._id === btn.dataset.editUni);
          if (u) openUniversityModal(u);
        })
      );
      $$("[data-del-uni]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          if (!confirm("Delete this university?")) return;
          try {
            await api(`/api/manage/universities/${btn.dataset.delUni}`, { method: "DELETE" });
            toast("University deleted.", "success");
            loadUniversities();
          } catch (err) {
            toast(err.message, "error");
          }
        })
      );
    } catch (err) {
      toast(err.message, "error");
    }
  }
  $("#addUniBtn").addEventListener("click", () => openUniversityModal());

  function openUniversityModal(uni = null) {
    const isEdit = Boolean(uni);
    const courses = [...(uni?.courses || [])];

    const renderCourses = () =>
      courses
        .map(
          (c, i) => `
        <div class="course-row" data-idx="${i}">
          <input type="text" class="c-name" placeholder="Course name" value="${escapeHtml(c.name)}">
          <input type="url" class="c-url" placeholder="https://drive.google.com/..." value="${escapeHtml(c.driveUrl)}">
          <button type="button" class="btn danger sm c-del" data-idx="${i}" aria-label="Remove course">&times; Remove</button>
        </div>`
        )
        .join("");

    openModal(
      isEdit ? "Edit University" : "Add University",
      `<form id="uniForm">
        <div class="form-grid two">
          <label class="field"><span>Short Code *</span><input id="ufCode" required value="${escapeHtml(uni?.code || "")}" placeholder="UOR"></label>
          <label class="field"><span>Logo Emoji</span><input id="ufLogo" value="${escapeHtml(uni?.logo || "🎓")}"></label>
        </div>
        <label class="field"><span>University Name *</span><input id="ufName" required value="${escapeHtml(uni?.name || "")}"></label>
        <div class="form-grid two">
          <label class="field"><span>Color Theme</span><select id="ufColor">${COLOR_CLASSES.map((c) => `<option ${uni?.colorClass === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
          <label class="field"><span>Sort Order</span><input id="ufOrder" type="number" value="${escapeHtml(uni?.order ?? 0)}"></label>
        </div>
        <label class="field"><span>Official Website URL</span><input id="ufWeb" type="url" value="${escapeHtml(uni?.websiteUrl || "")}"></label>
        <label class="field"><span>Introduction</span><textarea id="ufIntro" rows="3">${escapeHtml(uni?.intro || "")}</textarea></label>
        <div>
          <div class="card-head" style="margin-bottom:8px;">
            <strong style="font-size:13px;">Courses</strong>
            <button type="button" class="btn secondary sm" id="ufAddCourse">+ Add Course</button>
          </div>
          <div id="ufCoursesWrap">${renderCourses()}</div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn secondary" id="ufCancel">Cancel</button>
          <button type="submit" class="btn primary">${isEdit ? "Save Changes" : "Create University"}</button>
        </div>
      </form>`
    );

    const bindCourseDelete = () => {
      $$(".c-del").forEach((btn) =>
        btn.addEventListener("click", () => {
          syncCoursesFromDOM();
          courses.splice(Number(btn.dataset.idx), 1);
          $("#ufCoursesWrap").innerHTML = renderCourses();
          bindCourseDelete();
        })
      );
    };
    const syncCoursesFromDOM = () => {
      courses.length = 0;
      $$("#ufCoursesWrap .course-row").forEach((row) => {
        courses.push({
          name: row.querySelector(".c-name").value.trim(),
          driveUrl: row.querySelector(".c-url").value.trim()
        });
      });
    };
    bindCourseDelete();

    $("#ufAddCourse").addEventListener("click", () => {
      syncCoursesFromDOM();
      courses.push({ name: "", driveUrl: "" });
      $("#ufCoursesWrap").innerHTML = renderCourses();
      bindCourseDelete();
    });
    $("#ufCancel").addEventListener("click", closeModal);
    $("#uniForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      syncCoursesFromDOM();
      const payload = {
        code: $("#ufCode").value.trim().toUpperCase(),
        shortName: $("#ufCode").value.trim().toUpperCase(),
        name: $("#ufName").value.trim(),
        logo: $("#ufLogo").value.trim() || "🎓",
        colorClass: $("#ufColor").value,
        order: Number($("#ufOrder").value) || 0,
        websiteUrl: $("#ufWeb").value.trim(),
        intro: $("#ufIntro").value.trim(),
        courses: courses.filter((c) => c.name && c.driveUrl)
      };
      try {
        if (isEdit) {
          await api(`/api/manage/universities/${uni._id}`, { method: "PUT", body: JSON.stringify(payload) });
          toast("University updated!", "success");
        } else {
          await api("/api/manage/universities", { method: "POST", body: JSON.stringify(payload) });
          toast("University created!", "success");
        }
        closeModal();
        loadUniversities();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  // ==================== USERS CRUD ====================
  async function loadUsers() {
    try {
      const data = await api("/api/admin/users");
      cachedUsers = data.items || [];
      $("#usersTable").innerHTML = `
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Uploads</th><th>Last Login</th><th>Actions</th></tr></thead>
        <tbody>${
          cachedUsers
            .map((u) => {
              const isSelf = String(u.id) === String(currentUser.id);
              return `
                <tr>
                  <td><b>${escapeHtml(u.name)}</b> ${isSelf ? `<span class="badge gray">You</span>` : ""}</td>
                  <td>${escapeHtml(u.email)}</td>
                  <td><span class="badge ${u.role === "admin" ? "purple" : "yellow"}">${escapeHtml(u.role)}</span></td>
                  <td><span class="badge ${u.isActive ? "green" : "red"}">${u.isActive ? "Active" : "Disabled"}</span></td>
                  <td>${u.uploadCount || 0}</td>
                  <td style="white-space:nowrap;">${escapeHtml(fmtDate(u.lastLoginAt))}${u.lastLoginIp ? `<br><span class="muted sm-text">${escapeHtml(u.lastLoginIp)}</span>` : ""}</td>
                  <td class="row-actions">
                    <button class="btn secondary sm" data-edit-user="${escapeHtml(u.id)}">Edit</button>
                    ${isSelf ? "" : `<button class="btn danger sm" data-del-user="${escapeHtml(u.id)}">Delete</button>`}
                  </td>
                </tr>`;
            })
            .join("")
        }</tbody>`;

      $$("[data-edit-user]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const u = cachedUsers.find((x) => String(x.id) === btn.dataset.editUser);
          if (u) openUserModal(u);
        })
      );
      $$("[data-del-user]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          if (!confirm("Delete this user account?")) return;
          try {
            await api(`/api/admin/users/${btn.dataset.delUser}`, { method: "DELETE" });
            toast("User deleted.", "success");
            loadUsers();
          } catch (err) {
            toast(err.message, "error");
          }
        })
      );
    } catch (err) {
      toast(err.message, "error");
    }
  }
  $("#addUserBtn").addEventListener("click", () => openUserModal());

  function openUserModal(user = null) {
    const isEdit = Boolean(user);
    openModal(
      isEdit ? "Edit User Account" : "Create User / Uploader",
      `<form id="userForm">
        <label class="field"><span>Full Name *</span><input id="usName" required value="${escapeHtml(user?.name || "")}"></label>
        ${
          isEdit
            ? `<label class="field"><span>Email</span><input value="${escapeHtml(user.email)}" disabled></label>`
            : `<label class="field"><span>Email *</span><input id="usEmail" type="email" required placeholder="uploader@techpath.site"></label>`
        }
        <label class="field">
          <span>Role</span>
          <select id="usRole">
            <option value="uploader" ${user?.role === "uploader" || !user ? "selected" : ""}>Uploader (Study Materials, Universities &amp; My Account only)</option>
            <option value="admin" ${user?.role === "admin" ? "selected" : ""}>Admin (full access including traffic, IPs &amp; users)</option>
          </select>
        </label>
        <label class="field">
          <span>${isEdit ? "Reset Password (leave blank to keep current)" : "Password (min 8 characters) *"}</span>
          <input id="usPass" type="password" ${isEdit ? "" : "required"} minlength="8" autocomplete="new-password">
        </label>
        ${
          isEdit
            ? `<label class="checkbox-inline"><input type="checkbox" id="usActive" ${user.isActive ? "checked" : ""}> Account Active</label>`
            : ""
        }
        <div class="form-actions">
          <button type="button" class="btn secondary" id="usCancel">Cancel</button>
          <button type="submit" class="btn primary">${isEdit ? "Save Changes" : "Create User"}</button>
        </div>
      </form>`
    );

    $("#usCancel").addEventListener("click", closeModal);
    $("#userForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        if (isEdit) {
          const payload = {
            name: $("#usName").value.trim(),
            role: $("#usRole").value,
            isActive: $("#usActive").checked
          };
          if ($("#usPass").value) payload.newPassword = $("#usPass").value;
          await api(`/api/admin/users/${user.id}`, { method: "PUT", body: JSON.stringify(payload) });
          toast("User updated!", "success");
        } else {
          await api("/api/admin/users", {
            method: "POST",
            body: JSON.stringify({
              name: $("#usName").value.trim(),
              email: $("#usEmail").value.trim(),
              role: $("#usRole").value,
              password: $("#usPass").value
            })
          });
          toast("User created!", "success");
        }
        closeModal();
        loadUsers();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  }

  // ==================== SETTINGS ====================
  async function loadSettings() {
    try {
      const { settings } = await api("/api/admin/settings");
      $("#setIpLogging").checked = Boolean(settings.ipLoggingEnabled);
      $("#setGeoLookup").checked = Boolean(settings.geoLookupEnabled);
      $("#setRetentionDays").value = settings.ipRetentionDays ?? 90;
      $("#setPrivacyEnabled").checked = Boolean(settings.privacyNoticeEnabled);
      $("#setPrivacyText").value = settings.privacyNoticeText || "";
      $("#setNotifEnabled").checked = Boolean(settings.notificationEnabled);
      $("#setNotifText").value = settings.notificationText || "";
      $("#setNotifLinkText").value = settings.notificationLinkText || "";
      $("#setNotifUrl").value = settings.notificationUrl || "";
      $("#setTelegramUrl").value = settings.telegramUrl || "";
      $("#setMaintEnabled").checked = Boolean(settings.maintenanceEnabled);
      $("#setMaintTitle").value = settings.maintenanceTitle || "";
      $("#setMaintEta").value = settings.maintenanceEta || "";
      $("#setMaintMessage").value = settings.maintenanceMessage || "";
      $("#maintBadge").hidden = !settings.maintenanceEnabled;
    } catch (err) {
      toast(err.message, "error");
    }
  }

  $("#settingsForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          ipLoggingEnabled: $("#setIpLogging").checked,
          geoLookupEnabled: $("#setGeoLookup").checked,
          ipRetentionDays: Number($("#setRetentionDays").value) || 0,
          privacyNoticeEnabled: $("#setPrivacyEnabled").checked,
          privacyNoticeText: $("#setPrivacyText").value.trim(),
          notificationEnabled: $("#setNotifEnabled").checked,
          notificationText: $("#setNotifText").value.trim(),
          notificationLinkText: $("#setNotifLinkText").value.trim(),
          notificationUrl: $("#setNotifUrl").value.trim(),
          telegramUrl: $("#setTelegramUrl").value.trim(),
          maintenanceEnabled: $("#setMaintEnabled").checked,
          maintenanceTitle: $("#setMaintTitle").value.trim(),
          maintenanceEta: $("#setMaintEta").value.trim(),
          maintenanceMessage: $("#setMaintMessage").value.trim()
        })
      });
      $("#maintBadge").hidden = !$("#setMaintEnabled").checked;
      toast("Settings saved!", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  });

  // ==================== ACCOUNT PASSWORD ====================
  $("#passwordForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if ($("#newPassword").value !== $("#confirmPassword").value) {
      return toast("New passwords do not match.", "error");
    }
    try {
      await api("/api/auth/password", {
        method: "PUT",
        body: JSON.stringify({
          currentPassword: $("#curPassword").value,
          newPassword: $("#newPassword").value
        })
      });
      $("#passwordForm").reset();
      toast("Password updated successfully!", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  });

  checkSession();
})();
