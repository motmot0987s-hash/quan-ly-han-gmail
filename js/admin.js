/**
 * Admin Dashboard Controller (admin.html)
 * Full-privilege admin portal: check/edit any Gmail across all branches,
 * create customer branches with username/password, approve renewal requests,
 * change Admin username & password, and export/import JSON & CSV.
 */
(function () {
  "use strict";

  const Store = window.GmailStore;

  const PAGE_SIZE = 60;

  const state = {
    activeTab: "gmail", // gmail | customers | requests | backup
    serviceFilter: "all", // all | gmail | zoom | office365
    pricingService: "gmail", // gmail | zoom | office365
    search: "",
    tierFilter: "all", // all | ctv | retail
    customerFilter: "all",
    filter: "all",
    sort: "soonest",
    displayLimit: PAGE_SIZE,
    customerSearch: "",
    requestStatusFilter: "all",
    lastRefreshAt: Date.now(),
  };

  const $ = (id) => document.getElementById(id);

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDateTime(ms) {
    const d = new Date(ms);
    return (
      pad2(d.getDate()) +
      "/" +
      pad2(d.getMonth() + 1) +
      "/" +
      d.getFullYear() +
      ", " +
      pad2(d.getHours()) +
      ":" +
      pad2(d.getMinutes())
    );
  }

  function formatTimeOnly(ms) {
    const d = new Date(ms);
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }

  function formatDateOnly(ms) {
    if (!Number.isFinite(Number(ms)) || Number(ms) <= 0) return "—";
    const d = new Date(Number(ms));
    return pad2(d.getDate()) + "/" + pad2(d.getMonth() + 1) + "/" + d.getFullYear();
  }

  function toDatetimeLocalValue(ms) {
    const d = new Date(ms);
    return (
      d.getFullYear() +
      "-" +
      pad2(d.getMonth() + 1) +
      "-" +
      pad2(d.getDate()) +
      "T" +
      pad2(d.getHours()) +
      ":" +
      pad2(d.getMinutes())
    );
  }

  function slugifyUsername(name) {
    return String(name || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "d")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 20);
  }

  function showToast(message, type) {
    const container = $("toastContainer");
    const el = document.createElement("div");
    el.className = "toast" + (type ? " " + type : "");
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  function openModal(id) {
    $(id).classList.remove("hidden");
  }

  function closeModal(id) {
    $(id).classList.add("hidden");
  }

  function syncQuickDayChips(groupId, activeDays) {
    document.querySelectorAll(`#${groupId} .chip-btn`).forEach((btn) => {
      const val = Number(btn.getAttribute("data-days"));
      btn.classList.toggle("active", val === Number(activeDays));
    });
  }

  function checkAuthView() {
    const loggedIn = Store.isAdminLoggedIn();
    $("loginView").classList.toggle("hidden", loggedIn);
    $("adminView").classList.toggle("hidden", !loggedIn);
    if (loggedIn) {
      const cfg = Store.getAdminConfig();
      $("footerAdminUser").textContent = cfg.username;
      $("newAdminUser").value = cfg.username;
      const contactCfg = Store.getContactConfig();
      $("cfgZaloInput").value = contactCfg.zaloInput || "";
      $("cfgZaloLabel").value = contactCfg.zaloLabel || "Nhắn Zalo hỗ trợ";
      $("cfgShopUrl").value = contactCfg.shopUrl || "";
      syncPricingInputs();
      renderAll();
    }
  }

  function syncPricingInputs() {
    const p = Store.getPricingConfig(state.pricingService);
    [7, 15, 30, 90, 180, 365].forEach((d) => {
      const ctvEl = $("priceCtv" + d);
      const retEl = $("priceRetail" + d);
      if (ctvEl) ctvEl.value = String(p.ctv[d]);
      if (retEl) retEl.value = String(p.retail[d]);
    });
  }

  function syncCustomerOptions() {
    const customers = Store.loadCustomers();
    const accounts = Store.loadAccounts();
    const names = new Set(customers.map((c) => c.name));
    accounts.forEach((a) => names.add(a.customerName || "Khách lẻ"));

    $("customersDatalist").innerHTML = Array.from(names)
      .sort((a, b) => a.localeCompare(b, "vi"))
      .map((name) => `<option value="${escapeHtml(name)}"></option>`)
      .join("");

    const filterSelect = $("customerFilter");
    const prev = state.customerFilter;
    filterSelect.innerHTML = ['<option value="all">Tất cả nhánh khách</option>']
      .concat(
        Array.from(names)
          .sort((a, b) => a.localeCompare(b, "vi"))
          .map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`)
      )
      .join("");
    if (Array.from(filterSelect.options).some((o) => o.value === prev)) {
      filterSelect.value = prev;
    } else {
      state.customerFilter = "all";
      filterSelect.value = "all";
    }
  }

  function renderAll() {
    syncCustomerOptions();
    renderHeaderAndTabs();
    renderGmailTab();
    renderCustomersTab();
    renderRequestsTab();
    renderBackupTab();
  }

  function renderHeaderAndTabs() {
    const now = Date.now();
    const accounts = Store.loadAccounts();
    const customers = Store.loadCustomers();
    const pendingReqs = Store.loadRequests().filter((r) => r.status === "pending");

    let urgentCount = 0;
    let activeCount = 0;
    accounts.forEach((acc) => {
      const st = Store.computeStatus(acc, now);
      if (st.tier !== "expired") activeCount++;
      if (st.tier === "urgent" || st.tier === "expired") urgentCount++;
    });

    $("headerSubtitle").textContent =
      `${activeCount} tài khoản còn hiệu lực / ${accounts.length} tổng số · ${pendingReqs.length} yêu cầu chờ duyệt · Cập nhật ${formatTimeOnly(
        state.lastRefreshAt
      )}.`;

    $("kpiTotal").textContent = String(accounts.length);
    $("kpiUrgent").textContent = String(urgentCount);
    $("kpiCustomers").textContent = String(customers.length);
    $("kpiPendingReqs").textContent = String(pendingReqs.length);

    $("tabBadgeGmail").textContent = String(accounts.length);
    $("tabBadgeCustomers").textContent = String(customers.length);
    const reqBadge = $("tabBadgeRequests");
    reqBadge.textContent = String(pendingReqs.length);
    reqBadge.classList.toggle("alert", pendingReqs.length > 0);

    $("demoBanner").classList.toggle("hidden", !Store.hasDemoData());
  }

  function renderGmailTab() {
    const now = Date.now();
    const all = Store.loadAccounts().map((acc) => ({
      acc,
      svc: Store.normalizeServiceKey(acc.service),
      status: Store.computeStatus(acc, now),
    }));

    const svcCounts = {
      all: all.length,
      gmail: 0,
      zoom: 0,
      office365: 0,
      o365_slots: 0,
      o365_ctv: 0,
      o365_fam: 0,
    };
    all.forEach(({ acc, svc }) => {
      svcCounts[svc] = (svcCounts[svc] || 0) + 1;
      if (svc === "office365") {
        if (acc.customerName === "Khách lẻ MS365") {
          svcCounts.o365_slots += 1;
        } else if (acc.customerName === "MS365 Family Chủ") {
          svcCounts.o365_fam += 1;
        } else {
          svcCounts.o365_ctv += 1;
        }
      }
    });
    document.querySelectorAll("#adminServiceTabs [data-svc-count]").forEach((el) => {
      const k = el.getAttribute("data-svc-count");
      el.textContent = String(svcCounts[k] || 0);
    });

    const byCustomer = all.filter(({ acc, svc }) => {
      if (state.serviceFilter === "o365_slots") {
        if (svc !== "office365" || acc.customerName !== "Khách lẻ MS365") return false;
      } else if (state.serviceFilter === "o365_fam") {
        if (svc !== "office365" || acc.customerName !== "MS365 Family Chủ") return false;
      } else if (state.serviceFilter === "o365_ctv") {
        if (
          svc !== "office365" ||
          acc.customerName === "Khách lẻ MS365" ||
          acc.customerName === "MS365 Family Chủ"
        ) {
          return false;
        }
      } else if (state.serviceFilter !== "all" && svc !== state.serviceFilter) {
        return false;
      }
      if (state.tierFilter !== "all" && Store.getAccountTier(acc) !== state.tierFilter) {
        return false;
      }
      if (state.customerFilter !== "all" && (acc.customerName || "Khách lẻ") !== state.customerFilter) {
        return false;
      }
      return true;
    });

    const counts = { all: byCustomer.length, urgent: 0, soon: 0, safe: 0, expired: 0 };
    byCustomer.forEach(({ status }) => {
      counts[status.tier] = (counts[status.tier] || 0) + 1;
    });

    document.querySelectorAll("[data-count]").forEach((el) => {
      el.textContent = String(counts[el.getAttribute("data-count")] || 0);
    });

    const query = state.search.trim().toLowerCase();
    const filtered = byCustomer.filter(({ acc, status }) => {
      if (state.filter !== "all" && status.tier !== state.filter) return false;
      if (!query) return true;
      return (
        acc.email.toLowerCase().includes(query) ||
        (acc.customerName || "").toLowerCase().includes(query) ||
        (acc.orderCode || "").toLowerCase().includes(query) ||
        (acc.note || "").toLowerCase().includes(query) ||
        (acc.internalNote || "").toLowerCase().includes(query)
      );
    });

    filtered.sort((a, b) => {
      if (state.sort === "newest") {
        const diff = (b.acc.createdAt || 0) - (a.acc.createdAt || 0);
        if (diff !== 0) return diff;
        return b.acc.expiresAt - a.acc.expiresAt;
      }
      return a.acc.expiresAt - b.acc.expiresAt;
    });

    const grid = $("cardsGrid");
    const empty = $("emptyGmail");
    const loadMoreBar = $("adminLoadMoreBar");

    if (filtered.length === 0) {
      $("visibleCount").textContent = "0 tài khoản đang hiển thị";
      grid.innerHTML = "";
      empty.classList.remove("hidden");
      if (loadMoreBar) loadMoreBar.classList.add("hidden");
      return;
    }

    const visibleItems = filtered.slice(0, state.displayLimit);
    const remaining = filtered.length - visibleItems.length;
    const sortHint =
      state.sort === "newest" ? "mới thêm / ngày mua gần nhất trước" : "ưu tiên sắp hết hạn trước";
    $("visibleCount").textContent = remaining > 0
      ? `Hiển thị ${visibleItems.length} / ${filtered.length} tài khoản (${sortHint})`
      : `${filtered.length} tài khoản đang hiển thị (${sortHint})`;

    empty.classList.add("hidden");
    grid.innerHTML = visibleItems.map(({ acc, status }) => buildAdminCardHtml(acc, status)).join("");

    if (loadMoreBar) {
      loadMoreBar.classList.toggle("hidden", remaining <= 0);
      if (remaining > 0) {
        const nextStep = Math.min(PAGE_SIZE, remaining);
        $("btnLoadMore").textContent = `Hiển thị thêm (+${nextStep})`;
        $("btnShowAll").textContent = `Hiển thị tất cả (${filtered.length})`;
      }
    }
  }

  function buildAdminCardHtml(acc, status) {
    const hmsText =
      status.tier === "expired"
        ? "QUÁ HẠN"
        : `${pad2(status.hours)}:${pad2(status.minutes)}:${pad2(status.seconds)}`;
    const hmsClass = status.tier === "expired" ? "clock-hms expired" : "clock-hms";
    const orderDisplay = acc.orderCode ? escapeHtml(acc.orderCode) : "—";
    const customerDisplay = escapeHtml(acc.customerName || "Khách lẻ");
    const svc = Store.getServiceMeta(acc.service);
    const tier = Store.getAccountTier(acc);
    const tierText = tier === "ctv" ? "CTV" : "Khách lẻ";
    const priceInfo = Store.getCardDisplayPrice(acc);
    const noteText = acc.note ? escapeHtml(acc.note) : "Chưa có ghi chú — bấm để thêm";
    const noteClass = acc.note ? "note-box" : "note-box is-empty";
    const passHtml = acc.accountPassword
      ? `<div class="internal-note-pill" style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
           <span><strong>MK:</strong> ${escapeHtml(acc.accountPassword)}</span>
           <button type="button" class="copy-pill" data-action="copy-pass" data-pass="${escapeHtml(acc.accountPassword)}">Copy MK</button>
         </div>`
      : "";
    const internalHtml = acc.internalNote
      ? `<div class="internal-note-pill"><strong>Nội bộ:</strong> ${escapeHtml(acc.internalNote)}</div>`
      : "";

    return `
      <article class="account-card status-${status.tier}" data-id="${escapeHtml(acc.id)}">
        <div class="card-head">
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            <span class="service-badge svc-${svc.key}">${svc.badge}</span>
            <span class="tier-badge tier-${tier}">${tierText}</span>
            <span class="card-micro-label">${customerDisplay}</span>
          </div>
          <div class="card-head-right">
            <span class="status-badge badge-${status.tier}" data-role="badge">${status.badgeText}</span>
            <div class="icon-actions">
              <button type="button" class="icon-btn edit" data-action="edit" data-id="${escapeHtml(acc.id)}" title="Sửa tài khoản &amp; Ghi chú">✎</button>
              <button type="button" class="icon-btn del" data-action="delete" data-id="${escapeHtml(acc.id)}" title="Xóa tài khoản">&times;</button>
            </div>
          </div>
        </div>

        <div class="email-row">
          <span class="email-text" data-action="copy" data-email="${escapeHtml(acc.email)}" title="Bấm để sao chép: ${escapeHtml(acc.email)}">${escapeHtml(acc.email)}</span>
        </div>

        <div class="countdown-row">
          <div class="days-block">
            <span class="days-num" data-role="days">${pad2(status.days)}</span>
            <span class="days-unit">ngày</span>
          </div>
          <span class="${hmsClass}" data-role="hms">${hmsText}</span>
        </div>

        <div class="progress-meta">
          <span class="card-micro-label">THỜI HẠN CÒN LẠI</span>
          <span class="pct-badge" data-role="pct">${status.pct}%</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" data-role="bar" style="width: ${status.pct}%"></div>
        </div>

        <div class="meta-row">
          <div class="meta-col">
            <span class="card-micro-label">HẾT HẠN</span>
            <span class="meta-val">${formatDateTime(acc.expiresAt)}</span>
          </div>
          <div class="meta-col meta-col-right">
            <span class="card-micro-label">GIÁ (${tierText} / ${priceInfo.periodLabel})</span>
            <span class="price-tag">${priceInfo.formatted}</span>
          </div>
        </div>

        <div class="meta-row" style="border-top:none;padding-top:0;margin-bottom:8px;">
          <div class="meta-col">
            <span class="card-micro-label">MÃ ĐƠN: ${orderDisplay}</span>
          </div>
          <div class="meta-col meta-col-right">
            <span class="card-micro-label">THÊM/MUA: ${formatDateOnly(acc.createdAt)}</span>
          </div>
        </div>

        <div class="${noteClass}" data-action="edit" data-id="${escapeHtml(acc.id)}">
          <span class="note-text">${noteText}</span>
        </div>

        ${passHtml}
        ${internalHtml}

        <div class="card-action-row">
          <button type="button" class="card-renew-btn" data-action="renew" data-id="${escapeHtml(acc.id)}">
            GIA HẠN
          </button>
          <button type="button" class="card-zalo-btn" data-action="zalo-remind" data-id="${escapeHtml(acc.id)}" title="Chép lời nhắc hết hạn &amp; mở Zalo khách">
            Nhắn Zalo
          </button>
        </div>
      </article>
    `;
  }

  function renderCustomersTab() {
    const customers = Store.loadCustomers();
    const accounts = Store.loadAccounts();
    const now = Date.now();
    const q = state.customerSearch.trim().toLowerCase();

    const filtered = customers.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.username || "").toLowerCase().includes(q) ||
        (c.contact || "").toLowerCase().includes(q) ||
        (c.channel || "").toLowerCase().includes(q) ||
        (c.note || "").toLowerCase().includes(q)
      );
    });

    $("customerCountText").textContent = `${filtered.length} nhánh khách hàng`;
    const grid = $("customersGrid");
    const empty = $("emptyCustomers");

    if (filtered.length === 0) {
      grid.innerHTML = "";
      empty.classList.remove("hidden");
      return;
    }

    empty.classList.add("hidden");
    grid.innerHTML = filtered
      .map((c) => {
        const owned = accounts.filter(
          (a) => a.customerId === c.id || (a.customerName || "").toLowerCase() === c.name.toLowerCase()
        );
        let urgent = 0;
        owned.forEach((a) => {
          const st = Store.computeStatus(a, now);
          if (st.tier === "urgent" || st.tier === "expired" || st.tier === "soon") urgent++;
        });

        const u = escapeHtml(c.username || "—");
        const p = escapeHtml(c.password || "123456");
        const cTier = c.tier === "ctv" ? "ctv" : "retail";
        const cTierText = cTier === "ctv" ? "CTV (Giá đại lý)" : "Khách lẻ";
        const cPrice30 = Store.computePriceForDays(cTier, 30, 0, "gmail");
        const svcBreak = { gmail: 0, zoom: 0, office365: 0 };
        owned.forEach((a) => {
          const k = Store.normalizeServiceKey(a.service);
          svcBreak[k] = (svcBreak[k] || 0) + 1;
        });

        return `
          <article class="customer-card" data-cust-id="${escapeHtml(c.id)}">
            <div class="customer-head">
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:3px;">
                  <h3 class="customer-name">${escapeHtml(c.name)}</h3>
                  <span class="tier-badge tier-${cTier}">${cTierText}</span>
                </div>
                <div class="customer-contact">${escapeHtml(c.channel || "Zalo")}${
                  c.contact ? " · " + escapeHtml(c.contact) : ""
                }</div>
              </div>
              <div class="icon-actions">
                <button type="button" class="icon-btn" data-cust-action="edit" data-id="${escapeHtml(c.id)}" title="Sửa nhánh & mật khẩu">✎</button>
                <button type="button" class="icon-btn del" data-cust-action="delete" data-id="${escapeHtml(c.id)}" title="Xóa nhánh">&times;</button>
              </div>
            </div>

            <div class="cred-box">
              <span>TK: <strong>${u}</strong> | MK: <strong>${p}</strong></span>
              <button type="button" class="copy-pill" data-cust-action="copy-creds" data-user="${u}" data-pass="${p}" data-name="${escapeHtml(c.name)}">Copy</button>
            </div>

            <div class="customer-stats">
              ${svcBreak.gmail > 0 ? `<span class="service-badge svc-gmail">${svcBreak.gmail} Gmail</span>` : ""}
              ${svcBreak.zoom > 0 ? `<span class="service-badge svc-zoom">${svcBreak.zoom} Zoom</span>` : ""}
              ${svcBreak.office365 > 0 ? `<span class="service-badge svc-office365">${svcBreak.office365} Office 365</span>` : ""}
              ${owned.length === 0 ? '<span class="status-badge">0 tài khoản</span>' : ""}
              ${
                urgent > 0
                  ? `<span class="status-badge badge-soon">${urgent} sắp/cần gia hạn</span>`
                  : ""
              }
            </div>

            <div class="note-box readonly ${c.note ? "" : "is-empty"}">
              <span class="note-text">${escapeHtml(c.note || "Chưa có ghi chú cho nhánh khách này")}</span>
            </div>

            <div class="customer-actions">
              <button type="button" class="btn btn-sm btn-outline" data-cust-action="view-gmails" data-name="${escapeHtml(c.name)}">Xem TK (${owned.length})</button>
              <button type="button" class="btn btn-sm btn-primary" data-cust-action="add-gmail" data-name="${escapeHtml(c.name)}">+ Gán TK</button>
              ${
                Store.normalizeZaloUrl(c.contact)
                  ? `<button type="button" class="btn btn-sm btn-zalo-soft" data-cust-action="zalo-chat" data-id="${escapeHtml(c.id)}">Nhắn Zalo</button>`
                  : ""
              }
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderRequestsTab() {
    const all = Store.loadRequests();
    const filtered =
      state.requestStatusFilter === "all"
        ? all
        : all.filter((r) => r.status === state.requestStatusFilter);

    $("requestsCountText").textContent = `${filtered.length} yêu cầu`;
    const listEl = $("requestsList");
    const emptyEl = $("emptyRequests");

    if (filtered.length === 0) {
      listEl.innerHTML = "";
      emptyEl.classList.remove("hidden");
      return;
    }

    emptyEl.classList.add("hidden");
    const labels = {
      pending: { text: "Chờ duyệt", cls: "badge-soon" },
      approved: { text: "Đã duyệt gia hạn", cls: "badge-safe" },
      rejected: { text: "Đã đóng", cls: "badge-expired" },
    };

    listEl.innerHTML = filtered
      .map((req) => {
        const st = labels[req.status] || labels.pending;
        const rSvc = Store.getServiceMeta(req.service);
        const rTier = req.tier === "ctv" ? "ctv" : "retail";
        const rPrice =
          Number(req.estimatedPrice) > 0
            ? req.estimatedPrice
            : Store.computePriceForDays(rTier, req.requestedDays, 0, rSvc.key);
        const buttons =
          req.status === "pending"
            ? `
              <button type="button" class="btn btn-sm btn-accent" data-req-action="approve" data-id="${escapeHtml(req.id)}">Duyệt &amp; +${req.requestedDays} ngày</button>
              <button type="button" class="btn btn-sm btn-ghost-danger" data-req-action="reject" data-id="${escapeHtml(req.id)}">Đóng</button>
            `
            : `<span class="status-badge ${st.cls}">${st.text}</span>`;

        return `
          <div class="request-row status-${escapeHtml(req.status)}">
            <div class="request-info">
              <div class="request-title">
                <span class="service-badge svc-${rSvc.key}">${rSvc.badge}</span>
                <strong>${escapeHtml(req.email)}</strong>
                <span class="status-badge ${st.cls}">+${req.requestedDays} ngày</span>
                <span class="tier-badge tier-${rTier}">${rTier === "ctv" ? "CTV" : "Khách lẻ"} · ${Store.formatVnd(rPrice)}</span>
                <span class="card-micro-label">${escapeHtml(req.customerName || "Khách lẻ")}</span>
              </div>
              <div class="request-meta">
                Liên hệ: <strong>${escapeHtml(req.contactInfo || "—")}</strong> · Gửi lúc ${formatDateTime(req.createdAt)}
              </div>
              ${req.note ? `<div class="request-meta">Lời nhắn: ${escapeHtml(req.note)}</div>` : ""}
            </div>
            <div class="request-actions">${buttons}</div>
          </div>
        `;
      })
      .join("");
  }

  function renderBackupTab() {
    const syncCfg = Store.getSheetSyncConfig();
    if ($("sheetUrlInput") && !$("sheetUrlInput").value) {
      $("sheetUrlInput").value = syncCfg.sheetUrl || (window.SheetSync ? window.SheetSync.DEFAULT_SHEET_URL : "");
    }
    if ($("sheetSyncStatus")) {
      if (syncCfg.lastSyncAt && syncCfg.stats) {
        const o365Total = (syncCfg.stats.o365Ctv || 0) + (syncCfg.stats.o365Fam || 0) + (syncCfg.stats.o365Slots || 0);
        $("sheetSyncStatus").textContent =
          `Lần đồng bộ gần nhất (${formatDateTime(syncCfg.lastSyncAt)}): ${syncCfg.stats.total} TK ` +
          `(Zoom ${syncCfg.stats.zoom} · Office 365 ${o365Total} gồm ${syncCfg.stats.o365Slots} slot lẻ).`;
      } else {
        $("sheetSyncStatus").textContent = "Chưa đồng bộ trực tiếp trong phiên này.";
      }
    }
    if ($("appsScriptUrlInput")) {
      $("appsScriptUrlInput").value = syncCfg.appsScriptUrl || "";
    }
    if ($("chkAutoPushSheet")) {
      $("chkAutoPushSheet").checked = syncCfg.autoPushToSheet !== false;
    }
    if ($("appsScriptStatus")) {
      if (syncCfg.appsScriptUrl) {
        $("appsScriptStatus").textContent = syncCfg.lastPushAt
          ? `Đã kết nối · Lần ghi ngược gần nhất: ${formatDateTime(syncCfg.lastPushAt)}`
          : "Đã lưu link Apps Script (sẵn sàng tự động ghi ngược về Sheet).";
      } else {
        $("appsScriptStatus").textContent =
          "Chưa gắn link Apps Script (vẫn lưu bình thường trên trình duyệt).";
      }
    }

    const history = Store.loadHistory();
    const listEl = $("historyList");
    if (history.length === 0) {
      listEl.innerHTML =
        '<p class="hint-text" style="text-align:center;padding:24px 0;">Chưa có lịch sử thay đổi nào.</p>';
    } else {
      listEl.innerHTML = history
        .map(
          (item) => `
            <div class="history-item">
              <div>
                <strong>${escapeHtml(item.email)}</strong>
                <div class="history-meta">${escapeHtml(item.detail)} · ${formatDateTime(item.timestamp)}</div>
              </div>
              <span class="history-badge">${escapeHtml(item.action)}</span>
            </div>
          `
        )
        .join("");
    }
  }

  function tickLiveCountdowns() {
    const now = Date.now();
    $("footerClock").textContent =
      "Giờ hệ thống: " + formatDateTime(now) + ":" + pad2(new Date(now).getSeconds());

    if (!Store.isAdminLoggedIn() || state.activeTab !== "gmail") return;

    const cards = document.querySelectorAll("#cardsGrid .account-card");
    if (!cards.length) return;

    const accountsById = new Map(Store.loadAccounts().map((a) => [a.id, a]));
    let needsRerender = false;

    cards.forEach((card) => {
      const acc = accountsById.get(card.getAttribute("data-id"));
      if (!acc) return;

      const status = Store.computeStatus(acc, now);
      if (!card.classList.contains("status-" + status.tier)) needsRerender = true;

      const daysEl = card.querySelector('[data-role="days"]');
      const hmsEl = card.querySelector('[data-role="hms"]');
      const pctEl = card.querySelector('[data-role="pct"]');
      const barEl = card.querySelector('[data-role="bar"]');

      if (daysEl) daysEl.textContent = pad2(status.days);
      if (hmsEl) {
        if (status.tier === "expired") {
          hmsEl.textContent = "QUÁ HẠN";
          hmsEl.classList.add("expired");
        } else {
          hmsEl.textContent = `${pad2(status.hours)}:${pad2(status.minutes)}:${pad2(status.seconds)}`;
          hmsEl.classList.remove("expired");
        }
      }
      if (pctEl) pctEl.textContent = status.pct + "%";
      if (barEl) barEl.style.width = status.pct + "%";
    });

    if (needsRerender) renderAll();
  }

  function openAddGmailModal(presetCustomerName) {
    $("accountModalTitle").textContent = "Thêm tài khoản mới";
    $("btnSaveAccount").textContent = "Thêm tài khoản";
    $("fieldId").value = "";
    const mappedSvc =
      state.serviceFilter && state.serviceFilter.startsWith("o365_")
        ? "office365"
        : state.serviceFilter !== "all"
        ? state.serviceFilter
        : "gmail";
    $("fieldService").value = mappedSvc;
    $("fieldEmail").value = "";
    if ($("fieldAccountPassword")) $("fieldAccountPassword").value = "";
    const defaultBranch =
      presetCustomerName ||
      (state.serviceFilter === "o365_slots"
        ? "Khách lẻ MS365"
        : state.serviceFilter === "o365_fam"
        ? "MS365 Family Chủ"
        : "");
    $("fieldCustomer").value = defaultBranch;
    $("fieldDays").value = "30";
    $("fieldTotalDays").value = "30";
    $("fieldOrderCode").value = "";
    $("fieldCustomPrice").value = "";
    $("fieldNote").value = "";
    $("fieldInternalNote").value = "";
    $("fieldExpiresAt").value = toDatetimeLocalValue(Date.now() + 30 * Store.DAY_MS);
    syncQuickDayChips("quickAddDays", 30);
    openModal("accountModal");
    setTimeout(() => $("fieldEmail").focus(), 40);
  }

  function openEditGmailModal(id) {
    const acc = Store.loadAccounts().find((a) => a.id === id);
    if (!acc) return;

    const days = Math.max(0, Math.ceil((acc.expiresAt - Date.now()) / Store.DAY_MS));
    $("accountModalTitle").textContent = "Chỉnh sửa tài khoản & Ghi chú";
    $("btnSaveAccount").textContent = "Lưu thay đổi";
    $("fieldId").value = acc.id;
    $("fieldService").value = Store.normalizeServiceKey(acc.service);
    $("fieldEmail").value = acc.email;
    if ($("fieldAccountPassword")) $("fieldAccountPassword").value = acc.accountPassword || "";
    $("fieldCustomer").value = acc.customerName || "";
    $("fieldDays").value = String(days);
    $("fieldTotalDays").value = String(acc.totalDays || 30);
    $("fieldOrderCode").value = acc.orderCode || "";
    $("fieldCustomPrice").value = acc.customPrice > 0 ? String(acc.customPrice) : "";
    $("fieldNote").value = acc.note || "";
    $("fieldInternalNote").value = acc.internalNote || "";
    $("fieldExpiresAt").value = toDatetimeLocalValue(acc.expiresAt);
    syncQuickDayChips("quickAddDays", days);
    openModal("accountModal");
  }

  function openRenewModal(id) {
    const acc = Store.loadAccounts().find((a) => a.id === id);
    if (!acc) return;

    const defaultDays = Store.getDefaultPackageDays(acc);
    $("renewId").value = acc.id;
    $("renewEmailDisplay").textContent = acc.email;
    $("renewCurrentExpiry").textContent =
      `Khách: ${acc.customerName || "Khách lẻ"} · Hạn hiện tại: ${formatDateTime(acc.expiresAt)}`;
    $("renewDaysInput").value = String(defaultDays);
    $("renewMode").value = acc.expiresAt <= Date.now() ? "from_now" : "extend";
    $("renewOrderCode").value = "";
    $("renewNote").value = acc.note || "";
    syncQuickDayChips("quickRenewDays", defaultDays);
    updateRenewPreview();
    openModal("renewModal");
  }

  function updateRenewPreview() {
    const acc = Store.loadAccounts().find((a) => a.id === $("renewId").value);
    if (!acc) return;
    const days = Math.max(1, Number($("renewDaysInput").value) || 30);
    const mode = $("renewMode").value;
    const now = Date.now();
    const baseMs = mode === "from_now" || acc.expiresAt <= now ? now : acc.expiresAt;
    $("renewPreview").innerHTML =
      `Hạn mới dự kiến: <strong>${formatDateTime(baseMs + days * Store.DAY_MS)}</strong> (+${days} ngày)`;
  }

  function openCustomerModal(custId) {
    if (custId) {
      const cust = Store.loadCustomers().find((c) => c.id === custId);
      if (!cust) return;
      $("customerModalTitle").textContent = "Sửa Nhánh Khách Hàng & Mật khẩu";
      $("custId").value = cust.id;
      $("custName").value = cust.name;
      $("custTier").value = cust.tier === "ctv" ? "ctv" : "retail";
      $("custUsername").value = cust.username || slugifyUsername(cust.name);
      $("custPassword").value = cust.password || "123456";
      $("custChannel").value = cust.channel || "Zalo";
      $("custContact").value = cust.contact || "";
      $("custNote").value = cust.note || "";
    } else {
      $("customerModalTitle").textContent = "Thêm Nhánh Khách Hàng mới";
      $("custId").value = "";
      $("custName").value = "";
      $("custTier").value = "retail";
      $("custUsername").value = "";
      $("custPassword").value = "123456";
      $("custChannel").value = "Zalo";
      $("custContact").value = "";
      $("custNote").value = "";
    }
    openModal("customerModal");
    setTimeout(() => $("custName").focus(), 40);
  }

  function parseBulkLines(text, fallbackDays, fallbackCustomer, fallbackService) {
    return String(text || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .reduce((acc, line) => {
        const parts = line.split(/[|;\t]+/).map((p) => p.trim());
        const email = parts[0] || "";
        if (!email.includes("@")) return acc;
        const dVal = parts[1] ? Number(parts[1]) : fallbackDays;
        const days = Number.isFinite(dVal) && dVal > 0 ? Math.round(dVal) : fallbackDays;
        const customerName = parts[2] || fallbackCustomer || "Khách lẻ";
        const orderCode = parts[3] || "";
        const note = parts.slice(4).join(" - ") || "";
        acc.push({
          service: Store.normalizeServiceKey(fallbackService),
          email,
          days,
          customerName,
          orderCode,
          note,
        });
        return acc;
      }, []);
  }

  function updateBulkPreview() {
    const items = parseBulkLines(
      $("bulkText").value,
      Math.max(1, Number($("bulkDefaultDays").value) || 30),
      $("bulkDefaultCustomer").value.trim(),
      $("bulkDefaultService").value
    );
    $("bulkSummary").textContent =
      items.length > 0
        ? `Nhận diện ${items.length} tài khoản hợp lệ sẵn sàng thêm.`
        : "Chưa có dòng tài khoản hợp lệ nào.";
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll(".admin-tab").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-tab") === tabName);
    });
    $("tabPanelGmail").classList.toggle("hidden", tabName !== "gmail");
    $("tabPanelCustomers").classList.toggle("hidden", tabName !== "customers");
    $("tabPanelRequests").classList.toggle("hidden", tabName !== "requests");
    $("tabPanelBackup").classList.toggle("hidden", tabName !== "backup");
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    const rows = Store.loadAccounts();
    const header = [
      "Dich vu",
      "Tai khoan",
      "Nhanh khach hang",
      "Trang thai",
      "Ngay con lai",
      "Ngay het han",
      "Ma don",
      "Ghi chu",
      "Ghi chu noi bo",
    ];
    const now = Date.now();
    const lines = [header.join(",")].concat(
      rows.map((acc) => {
        const st = Store.computeStatus(acc, now);
        const svc = Store.getServiceMeta(acc.service);
        return [
          svc.label,
          acc.email,
          acc.customerName || "Khách lẻ",
          st.badgeText,
          st.days,
          formatDateTime(acc.expiresAt),
          acc.orderCode || "",
          acc.note || "",
          acc.internalNote || "",
        ]
          .map((v) => '"' + String(v).replace(/"/g, '""') + '"')
          .join(",");
      })
    );
    downloadFile(
      `quan-ly-gmail-${new Date().toISOString().slice(0, 10)}.csv`,
      "\uFEFF" + lines.join("\n"),
      "text/csv;charset=utf-8;"
    );
    showToast("Đã xuất bảng CSV!", "success");
  }

  let isSyncingSheet = false;

  async function runGoogleSheetSync() {
    if (isSyncingSheet) return;
    if (!window.SheetSync) {
      showToast("Không tìm thấy mô-đun đồng bộ Google Sheet.", "error");
      return;
    }

    const syncButtons = [
      $("btnSyncGoogleSheet"),
      $("btnSyncFromDemoBanner"),
      $("btnSyncGoogleSheetPanel"),
    ].filter(Boolean);
    const savedLabels = syncButtons.map((b) => b.textContent);

    isSyncingSheet = true;
    syncButtons.forEach((b) => {
      b.disabled = true;
      b.textContent = "Đang tải từ Google Sheet...";
    });

    try {
      const cfg = Store.getSheetSyncConfig();
      const inputVal = $("sheetUrlInput") ? $("sheetUrlInput").value.trim() : "";
      const sheetUrl = inputVal || cfg.sheetUrl || window.SheetSync.DEFAULT_SHEET_URL;
      if ($("sheetUrlInput")) $("sheetUrlInput").value = sheetUrl;

      const result = await window.SheetSync.syncFromGoogleSheet(sheetUrl);
      const merged = Store.mergeSheetSyncData({
        accounts: result.accounts,
        customers: result.customers,
        stats: result.stats,
        sheetUrl,
      });

      state.displayLimit = PAGE_SIZE;
      renderAll();
      const o365Total =
        result.stats.o365Ctv + result.stats.o365Fam + result.stats.o365Slots;
      showToast(
        `Đồng bộ xong ${merged.syncedCount} TK từ Google Sheet (Zoom ${result.stats.zoom} · Office 365 ${o365Total})!`,
        "success"
      );
    } catch (err) {
      showToast(
        "Đồng bộ Google Sheet thất bại: " + ((err && err.message) || "Lỗi mạng"),
        "error"
      );
    } finally {
      isSyncingSheet = false;
      syncButtons.forEach((b, idx) => {
        b.disabled = false;
        b.textContent = savedLabels[idx];
      });
    }
  }

  async function pushAccountToSheetIfEnabled(account, actionType, extraOpts) {
    if (!account || !window.SheetSync) return;
    const cfg = Store.getSheetSyncConfig();
    if (!cfg.appsScriptUrl || !cfg.autoPushToSheet) return;
    try {
      const res = await window.SheetSync.pushAccountToGoogleSheet(
        account,
        actionType,
        cfg.appsScriptUrl,
        extraOpts
      );
      Store.saveSheetSyncConfig({ lastPushAt: Date.now() });
      renderBackupTab();
      const tabName = (res && res.result && res.result.tab) || "Google Sheet";
      const logSuffix = res && res.logTab ? ` & "${res.logTab}"` : "";
      showToast(`Đã ghi ngược lên tab "${tabName}"${logSuffix}!`, "success");
    } catch (err) {
      showToast(
        "Đã lưu trên web nhưng chưa đẩy về Google Sheet: " +
          ((err && err.message) || "Lỗi Apps Script"),
        "error"
      );
    }
  }

  function buildRenewZaloMessage(acc, days) {
    const svc = Store.getServiceMeta(acc.service);
    return (
      `Chào ${acc.customerName || "bạn"}, tài khoản ${svc.label} ${acc.email}` +
      (acc.orderCode ? ` (đơn ${acc.orderCode})` : "") +
      ` vừa được gia hạn thêm +${days} ngày. Hạn mới đến ${formatDateTime(acc.expiresAt)}. Cảm ơn bạn!`
    );
  }

  function notifyRenewViaZalo(acc, days, shouldCopy, shouldOpenZalo) {
    if (!acc) return;
    const msg = buildRenewZaloMessage(acc, days);
    if ((shouldCopy || shouldOpenZalo) && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
    if (!shouldOpenZalo) return;

    const cust = Store.loadCustomers().find((c) => c.id === acc.customerId);
    const custZalo = cust ? Store.normalizeZaloUrl(cust.contact) : "";
    const targetUrl = custZalo || Store.getContactConfig().zaloUrl;
    if (!targetUrl) {
      showToast("Đã chép tin báo gia hạn! (Chưa có link Zalo để mở thẳng)", "success");
      return;
    }
    showToast("Đã chép tin xác nhận gia hạn! Chỉ cần Dán (Ctrl+V) vào Zalo.", "success");
    window.open(targetUrl, "_blank", "noopener");
  }

  function handleRenewSubmit(openZaloAfter) {
    const id = $("renewId").value;
    const days = Math.max(1, Number($("renewDaysInput").value) || 30);
    const renewNote = $("renewNote").value.trim();
    const updated = Store.renewAccount(id, {
      days,
      mode: $("renewMode").value,
      orderCode: $("renewOrderCode").value.trim(),
      note: renewNote,
    });
    closeModal("renewModal");
    if (!updated) return;

    renderAll();
    const shouldCopy = $("chkRenewCopyZalo") ? $("chkRenewCopyZalo").checked : true;
    showToast(
      `Đã gia hạn +${days} ngày cho ${updated.email}!${shouldCopy ? " (Đã chép tin báo khách)" : ""}`,
      "success"
    );
    notifyRenewViaZalo(updated, days, shouldCopy, openZaloAfter);
    pushAccountToSheetIfEnabled(updated, "renew", { addedDays: days, note: renewNote });
  }

  function bindEvents() {
    // Admin Login
    $("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const ok = await Store.loginAdmin($("loginUser").value, $("loginPass").value);
      $("loginError").classList.toggle("hidden", ok);
      if (ok) {
        $("loginPass").value = "";
        checkAuthView();
        showToast("Đăng nhập Admin thành công!", "success");
      }
    });

    $("btnLogout").addEventListener("click", () => {
      Store.logoutAdmin();
      checkAuthView();
    });

    // Header Actions
    $("btnAddGmail").addEventListener("click", () => openAddGmailModal(""));
    $("btnEmptyAddGmail").addEventListener("click", () => openAddGmailModal(""));
    $("btnAddCustomer").addEventListener("click", () => openCustomerModal(null));
    $("btnAddCustomerTab").addEventListener("click", () => openCustomerModal(null));
    $("btnBulkImport").addEventListener("click", () => {
      $("bulkText").value = "";
      updateBulkPreview();
      openModal("bulkModal");
    });

    $("btnClearDemo").addEventListener("click", () => {
      Store.clearDemoData();
      renderAll();
      showToast("Đã xóa toàn bộ dữ liệu mẫu!", "success");
    });

    [$("btnSyncGoogleSheet"), $("btnSyncFromDemoBanner"), $("btnSyncGoogleSheetPanel")].forEach((btn) => {
      if (btn) btn.addEventListener("click", runGoogleSheetSync);
    });

    // Tabs
    document.querySelectorAll(".admin-tab").forEach((tab) => {
      tab.addEventListener("click", () => switchTab(tab.getAttribute("data-tab")));
    });

    // Service branch tabs in Admin Tab 1
    document.querySelectorAll("#adminServiceTabs .service-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#adminServiceTabs .service-tab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.serviceFilter = btn.getAttribute("data-service");
        state.displayLimit = PAGE_SIZE;
        renderGmailTab();
      });
    });

    // Gmail filters
    $("tierFilter").addEventListener("change", (e) => {
      state.tierFilter = e.target.value;
      state.displayLimit = PAGE_SIZE;
      renderGmailTab();
    });

    $("customerFilter").addEventListener("change", (e) => {
      state.customerFilter = e.target.value;
      state.displayLimit = PAGE_SIZE;
      renderGmailTab();
    });

    $("searchInput").addEventListener("input", (e) => {
      state.search = e.target.value;
      $("btnClearSearch").classList.toggle("hidden", !state.search);
      state.displayLimit = PAGE_SIZE;
      renderGmailTab();
    });

    $("btnClearSearch").addEventListener("click", () => {
      state.search = "";
      $("searchInput").value = "";
      $("btnClearSearch").classList.add("hidden");
      state.displayLimit = PAGE_SIZE;
      renderGmailTab();
    });

    document.querySelectorAll(".sort-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".sort-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.sort = btn.getAttribute("data-sort");
        state.displayLimit = PAGE_SIZE;
        renderGmailTab();
      });
    });

    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        document.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        state.filter = pill.getAttribute("data-filter");
        state.displayLimit = PAGE_SIZE;
        renderGmailTab();
      });
    });

    $("btnLoadMore").addEventListener("click", () => {
      state.displayLimit += PAGE_SIZE;
      renderGmailTab();
    });

    $("btnShowAll").addEventListener("click", () => {
      state.displayLimit = Infinity;
      renderGmailTab();
    });

    // Gmail card actions
    $("cardsGrid").addEventListener("click", (e) => {
      const target = e.target.closest("[data-action]");
      if (!target) return;
      const action = target.getAttribute("data-action");
      const id = target.getAttribute("data-id");

      if (action === "copy") {
        const email = target.getAttribute("data-email");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(email).then(() => showToast(`Đã chép: ${email}`, "success"));
        } else {
          showToast(email);
        }
      } else if (action === "copy-pass") {
        const pass = target.getAttribute("data-pass");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(pass).then(() => showToast("Đã chép mật khẩu!", "success"));
        } else {
          showToast(pass);
        }
      } else if (action === "edit") {
        openEditGmailModal(id);
      } else if (action === "renew") {
        openRenewModal(id);
      } else if (action === "zalo-remind") {
        openZaloReminderForAccount(id);
      } else if (action === "delete") {
        const acc = Store.loadAccounts().find((a) => a.id === id);
        if (acc && confirm(`Xóa Gmail ${acc.email}?`)) {
          Store.deleteAccount(id);
          renderAll();
          showToast(`Đã xóa ${acc.email}`);
        }
      }
    });

    // Customers search & actions
    $("customerSearchInput").addEventListener("input", (e) => {
      state.customerSearch = e.target.value;
      renderCustomersTab();
    });

    $("customersGrid").addEventListener("click", (e) => {
      const target = e.target.closest("[data-cust-action]");
      if (!target) return;
      const action = target.getAttribute("data-cust-action");

      if (action === "edit") {
        openCustomerModal(target.getAttribute("data-id"));
      } else if (action === "delete") {
        const id = target.getAttribute("data-id");
        const cust = Store.loadCustomers().find((c) => c.id === id);
        if (cust && confirm(`Xóa nhánh "${cust.name}"? (Các Gmail giữ nguyên, chuyển về Khách lẻ)`)) {
          Store.deleteCustomer(id);
          renderAll();
          showToast(`Đã xóa nhánh ${cust.name}`);
        }
      } else if (action === "copy-creds") {
        const u = target.getAttribute("data-user");
        const p = target.getAttribute("data-pass");
        const name = target.getAttribute("data-name");
        const text = `Nhánh: ${name} | TK: ${u} | MK: ${p}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => showToast(`Đã chép TK/MK của ${name}`, "success"));
        } else {
          showToast(text);
        }
      } else if (action === "view-gmails") {
        state.customerFilter = target.getAttribute("data-name");
        switchTab("gmail");
        renderGmailTab();
        $("customerFilter").value = state.customerFilter;
      } else if (action === "add-gmail") {
        openAddGmailModal(target.getAttribute("data-name"));
      } else if (action === "zalo-chat") {
        openZaloForCustomer(target.getAttribute("data-id"));
      }
    });

    // Auto-suggest username while typing new customer name
    $("custName").addEventListener("input", () => {
      if (!$("custId").value) {
        $("custUsername").value = slugifyUsername($("custName").value);
      }
    });

    // Requests filter & approve/reject
    $("reqStatusFilter").addEventListener("change", (e) => {
      state.requestStatusFilter = e.target.value;
      renderRequestsTab();
    });

    $("requestsList").addEventListener("click", (e) => {
      const target = e.target.closest("[data-req-action]");
      if (!target) return;
      const action = target.getAttribute("data-req-action");
      const id = target.getAttribute("data-id");

      if (action === "approve") {
        const res = Store.approveRenewalRequest(id);
        if (res) {
          renderAll();
          showToast(`Đã duyệt & cộng +${res.request.requestedDays} ngày cho ${res.request.email}!`, "success");
          if (res.account) {
            pushAccountToSheetIfEnabled(res.account, "renew", {
              addedDays: res.request.requestedDays,
              note: res.request.note || `Duyệt yêu cầu của ${res.request.customerName}`,
            });
          }
        }
      } else if (action === "reject") {
        Store.rejectRenewalRequest(id);
        renderAll();
        showToast("Đã đóng yêu cầu gia hạn.");
      }
    });

    // Add/Edit Gmail form sync
    $("fieldDays").addEventListener("input", () => {
      const days = Math.max(0, Number($("fieldDays").value) || 0);
      $("fieldExpiresAt").value = toDatetimeLocalValue(Date.now() + days * Store.DAY_MS);
      if (days >= 1 && !$("fieldId").value) $("fieldTotalDays").value = String(days);
      syncQuickDayChips("quickAddDays", days);
    });

    $("fieldExpiresAt").addEventListener("change", () => {
      const ms = new Date($("fieldExpiresAt").value).getTime();
      if (Number.isFinite(ms)) {
        const days = Math.max(0, Math.ceil((ms - Date.now()) / Store.DAY_MS));
        $("fieldDays").value = String(days);
        syncQuickDayChips("quickAddDays", days);
      }
    });

    $("quickAddDays").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-days]");
      if (!btn) return;
      const days = Number(btn.getAttribute("data-days"));
      $("fieldDays").value = String(days);
      $("fieldTotalDays").value = String(days);
      $("fieldExpiresAt").value = toDatetimeLocalValue(Date.now() + days * Store.DAY_MS);
      syncQuickDayChips("quickAddDays", days);
    });

    $("accountForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("fieldId").value;
      const payload = {
        service: $("fieldService").value,
        email: $("fieldEmail").value.trim(),
        accountPassword: $("fieldAccountPassword") ? $("fieldAccountPassword").value.trim() : "",
        customerName: $("fieldCustomer").value.trim() || "Khách lẻ",
        expiresAt: new Date($("fieldExpiresAt").value).getTime(),
        totalDays: Math.max(1, Number($("fieldTotalDays").value) || 30),
        orderCode: $("fieldOrderCode").value.trim(),
        customPrice: Number($("fieldCustomPrice").value) || 0,
        note: $("fieldNote").value.trim(),
        internalNote: $("fieldInternalNote").value.trim(),
      };

      if (!payload.email || !Number.isFinite(payload.expiresAt)) {
        showToast("Vui lòng nhập email và ngày hết hạn hợp lệ.", "error");
        return;
      }

      let savedAcc;
      if (id) {
        savedAcc = Store.updateAccount(id, payload);
        showToast(`Đã cập nhật ${payload.email}`, "success");
      } else {
        savedAcc = Store.addAccount(payload);
        showToast(`Đã thêm ${payload.email}`, "success");
      }

      closeModal("accountModal");
      state.lastRefreshAt = Date.now();
      renderAll();
      if (savedAcc) pushAccountToSheetIfEnabled(savedAcc, "upsert");
    });

    // Quick Renew
    $("quickRenewDays").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-days]");
      if (!btn) return;
      const days = Number(btn.getAttribute("data-days"));
      $("renewDaysInput").value = String(days);
      syncQuickDayChips("quickRenewDays", days);
      updateRenewPreview();
    });

    $("renewDaysInput").addEventListener("input", () => {
      syncQuickDayChips("quickRenewDays", $("renewDaysInput").value);
      updateRenewPreview();
    });
    $("renewMode").addEventListener("change", updateRenewPreview);

    $("renewForm").addEventListener("submit", (e) => {
      e.preventDefault();
      handleRenewSubmit(false);
    });

    if ($("btnRenewAndZalo")) {
      $("btnRenewAndZalo").addEventListener("click", () => {
        if (!$("renewForm").reportValidity()) return;
        handleRenewSubmit(true);
      });
    }

    // Customer Branch Form
    $("customerForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("custId").value;
      const payload = {
        name: $("custName").value.trim(),
        tier: $("custTier").value,
        username: $("custUsername").value.trim(),
        password: $("custPassword").value.trim(),
        channel: $("custChannel").value,
        contact: $("custContact").value.trim(),
        note: $("custNote").value.trim(),
      };
      if (!payload.name || !payload.username || !payload.password) return;

      if (id) {
        Store.updateCustomer(id, payload);
        showToast(`Đã cập nhật nhánh ${payload.name}`, "success");
      } else {
        Store.addCustomer(payload);
        showToast(`Đã tạo nhánh ${payload.name} (TK: ${payload.username})`, "success");
      }
      closeModal("customerModal");
      renderAll();
    });

    // Bulk Import
    $("bulkText").addEventListener("input", updateBulkPreview);
    $("bulkDefaultDays").addEventListener("input", updateBulkPreview);
    $("bulkDefaultCustomer").addEventListener("input", updateBulkPreview);
    $("bulkDefaultService").addEventListener("change", updateBulkPreview);
    $("bulkForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const items = parseBulkLines(
        $("bulkText").value,
        Math.max(1, Number($("bulkDefaultDays").value) || 30),
        $("bulkDefaultCustomer").value.trim(),
        $("bulkDefaultService").value
      );
      if (items.length === 0) {
        showToast("Chưa có dòng tài khoản hợp lệ nào.", "error");
        return;
      }
      Store.bulkAddAccounts(items);
      closeModal("bulkModal");
      renderAll();
      showToast(`Đã thêm ${items.length} tài khoản!`, "success");
    });

    // Admin Credentials Form
    $("adminCredsForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const nextUser = await Store.changeAdminCredentials(
          $("curAdminPass").value,
          $("newAdminUser").value,
          $("newAdminPass").value
        );
        $("curAdminPass").value = "";
        $("newAdminPass").value = "";
        $("footerAdminUser").textContent = nextUser;
        renderBackupTab();
        showToast(`Đã đổi tài khoản Admin thành "${nextUser}"!`, "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    // Pricing Service Sub-Tabs + Config Form (CTV vs Retail per Service)
    document.querySelectorAll("#pricingServiceTabs .pricing-svc-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#pricingServiceTabs .pricing-svc-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.pricingService = btn.getAttribute("data-pricing-svc");
        syncPricingInputs();
      });
    });

    $("pricingConfigForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const ctv = {};
      const retail = {};
      [7, 15, 30, 90, 180, 365].forEach((d) => {
        ctv[d] = Number($("priceCtv" + d).value) || 0;
        retail[d] = Number($("priceRetail" + d).value) || 0;
      });
      Store.savePricingConfig(state.pricingService, { ctv, retail });
      renderAll();
      showToast(`Đã lưu bảng giá ${Store.getServiceMeta(state.pricingService).label} (CTV & Khách lẻ)!`, "success");
    });

    // Zalo & Shop Contact Config Form
    $("contactConfigForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const saved = Store.saveContactConfig({
        zaloInput: $("cfgZaloInput").value,
        zaloLabel: $("cfgZaloLabel").value,
        shopUrl: $("cfgShopUrl").value,
      });
      renderBackupTab();
      showToast(
        saved.zaloUrl
          ? `Đã lưu link Zalo: ${saved.zaloUrl}`
          : "Đã lưu cấu hình (link Zalo đang tắt).",
        "success"
      );
    });

    // Backup & History
    $("btnClearHistory").addEventListener("click", () => {
      Store.clearHistory();
      renderBackupTab();
      showToast("Đã xóa nhật ký.");
    });

    $("btnExportJson").addEventListener("click", () => {
      downloadFile(
        `he-thong-gmail-${new Date().toISOString().slice(0, 10)}.json`,
        Store.exportJsonPayload(),
        "application/json"
      );
      showToast("Đã tải file sao lưu JSON!", "success");
    });

    $("btnExportCsv").addEventListener("click", exportCsv);

    if ($("btnSaveAppsScript")) {
      $("btnSaveAppsScript").addEventListener("click", () => {
        const url = $("appsScriptUrlInput").value.trim();
        const autoPush = $("chkAutoPushSheet") ? $("chkAutoPushSheet").checked : true;
        Store.saveSheetSyncConfig({ appsScriptUrl: url, autoPushToSheet: autoPush });
        renderBackupTab();
        showToast(
          url ? "Đã lưu link Apps Script!" : "Đã tắt liên kết Apps Script.",
          "success"
        );
      });
    }

    if ($("chkAutoPushSheet")) {
      $("chkAutoPushSheet").addEventListener("change", (e) => {
        Store.saveSheetSyncConfig({ autoPushToSheet: e.target.checked });
      });
    }

    if ($("btnTestAppsScript")) {
      $("btnTestAppsScript").addEventListener("click", async () => {
        const url = $("appsScriptUrlInput") ? $("appsScriptUrlInput").value.trim() : "";
        if (!url) {
          showToast("Vui lòng dán URL Apps Script Web App trước.", "error");
          return;
        }
        const btn = $("btnTestAppsScript");
        btn.disabled = true;
        btn.textContent = "Đang kiểm tra...";
        try {
          const res = await window.SheetSync.pingAppsScript(url);
          Store.saveSheetSyncConfig({
            appsScriptUrl: url,
            autoPushToSheet: $("chkAutoPushSheet") ? $("chkAutoPushSheet").checked : true,
          });
          renderBackupTab();
          showToast(
            `Kết nối thành công tới "${res.sheetName || "Google Sheet"}" (${(res.tabs || []).length} tab)!`,
            "success"
          );
        } catch (err) {
          showToast("Kết nối thất bại: " + ((err && err.message) || "Lỗi"), "error");
        } finally {
          btn.disabled = false;
          btn.textContent = "Kiểm tra kết nối";
        }
      });
    }

    if ($("btnOpenAppsScriptGuide")) {
      $("btnOpenAppsScriptGuide").addEventListener("click", () => {
        if ($("appsScriptPreview") && window.SheetSync) {
          $("appsScriptPreview").value = window.SheetSync.APPS_SCRIPT_CODE;
        }
        openModal("appsScriptGuideModal");
      });
    }

    if ($("btnCopyAppsScriptCode")) {
      $("btnCopyAppsScriptCode").addEventListener("click", () => {
        const code = window.SheetSync ? window.SheetSync.APPS_SCRIPT_CODE : "";
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(() => showToast("Đã chép mã Code.gs!", "success"));
        } else if ($("appsScriptPreview")) {
          $("appsScriptPreview").select();
          document.execCommand("copy");
          showToast("Đã chép mã Code.gs!", "success");
        }
      });
    }

    $("importFileInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = Store.importJsonPayload(String(reader.result || ""));
          renderAll();
          showToast(`Đã khôi phục ${imported.length} tài khoản!`, "success");
        } catch (err) {
          showToast("File JSON không hợp lệ: " + err.message, "error");
        }
        e.target.value = "";
      };
      reader.readAsText(file);
    });

    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close")));
    });
    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.add("hidden");
      });
    });
  }

  function openZaloForCustomer(custId) {
    const cust = Store.loadCustomers().find((c) => c.id === custId);
    if (!cust) return;
    const zaloUrl = Store.normalizeZaloUrl(cust.contact);
    if (!zaloUrl) {
      showToast("Khách hàng chưa có SĐT hoặc link Zalo hợp lệ.", "error");
      return;
    }
    window.open(zaloUrl, "_blank", "noopener");
  }

  function openZaloReminderForAccount(accountId) {
    const acc = Store.loadAccounts().find((a) => a.id === accountId);
    if (!acc) return;
    const cust = Store.loadCustomers().find((c) => c.id === acc.customerId);
    const custZalo = cust ? Store.normalizeZaloUrl(cust.contact) : "";
    const fallbackZalo = Store.getContactConfig().zaloUrl;
    const targetUrl = custZalo || fallbackZalo;

    const svc = Store.getServiceMeta(acc.service);
    const msg =
      `Chào ${acc.customerName || "bạn"}, tài khoản ${svc.label} ${acc.email}` +
      (acc.orderCode ? ` (đơn ${acc.orderCode})` : "") +
      ` có hạn đến ${formatDateTime(acc.expiresAt)}. Bạn có muốn gia hạn thêm không ạ?`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }

    if (!targetUrl) {
      showToast("Đã chép lời nhắc! (Khách chưa có SĐT Zalo để mở thẳng)", "success");
      return;
    }
    showToast("Đã chép tin nhắn nhắc hạn! Chỉ cần Dán vào Zalo.", "success");
    window.open(targetUrl, "_blank", "noopener");
  }

  function init() {
    bindEvents();
    checkAuthView();
    tickLiveCountdowns();
    setInterval(tickLiveCountdowns, 1000);
    setInterval(() => {
      if (Store.isAdminLoggedIn()) {
        state.lastRefreshAt = Date.now();
        renderHeaderAndTabs();
      }
    }, 30000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
