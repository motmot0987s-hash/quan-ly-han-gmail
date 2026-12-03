/**
 * Customer Portal Controller (index.html)
 * Supports branch login (username/password) OR exact single-Gmail lookup so each customer
 * only sees their own branch's Gmail expirations, plus live countdown & renewal requests.
 */
(function () {
  "use strict";

  const Store = window.GmailStore;

  const state = {
    gateMode: "branch", // branch | email
    serviceFilter: "all", // all | gmail | zoom | office365
    search: "",
    filter: "all",
    sort: "soonest",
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

  function syncSessionView() {
    const session = Store.getCustomerSession();
    const loggedIn = Boolean(session);

    $("customerGateView").classList.toggle("hidden", loggedIn);
    $("customerDashView").classList.toggle("hidden", !loggedIn);

    if (!loggedIn) {
      return;
    }

    const tierTag = session.tier === "ctv" ? "CTV (GIÁ CỘNG TÁC VIÊN)" : "KHÁCH LẺ";
    if (session.mode === "branch") {
      $("sessionModeLabel").textContent = tierTag;
      $("sessionDisplayName").textContent = `${session.customerName} (@${session.username})`;
    } else {
      $("sessionModeLabel").textContent = `TRA CỨU TÀI KHOẢN · ${tierTag}`;
      $("sessionDisplayName").textContent = session.email;
    }

    renderDashboard();
  }

  function getScopedFilteredAccounts() {
    const session = Store.getCustomerSession();
    const now = Date.now();
    const scoped = Store.getCustomerScopedAccounts(session).map((acc) => ({
      acc,
      svc: Store.normalizeServiceKey(acc.service),
      status: Store.computeStatus(acc, now),
    }));

    const svcCounts = { all: scoped.length, gmail: 0, zoom: 0, office365: 0 };
    scoped.forEach(({ svc }) => {
      svcCounts[svc] = (svcCounts[svc] || 0) + 1;
    });

    const byService =
      state.serviceFilter === "all"
        ? scoped
        : scoped.filter(({ svc }) => svc === state.serviceFilter);

    const counts = { all: byService.length, urgent: 0, soon: 0, safe: 0, expired: 0 };
    byService.forEach(({ status }) => {
      counts[status.tier] = (counts[status.tier] || 0) + 1;
    });

    const query = state.search.trim().toLowerCase();
    const filtered = byService.filter(({ acc, status }) => {
      if (state.filter !== "all" && status.tier !== state.filter) return false;
      if (!query) return true;
      return (
        acc.email.toLowerCase().includes(query) ||
        (acc.orderCode || "").toLowerCase().includes(query) ||
        (acc.note || "").toLowerCase().includes(query)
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

    return { scoped, filtered, counts, svcCounts, session };
  }

  function renderDashboard() {
    const { scoped, filtered, counts, svcCounts, session } = getScopedFilteredAccounts();
    const scopedIds = new Set(scoped.map(({ acc }) => acc.id));
    const myRequests = Store.loadRequests().filter((r) => scopedIds.has(r.accountId));
    const pendingByAccId = new Map();
    myRequests
      .filter((r) => r.status === "pending")
      .forEach((r) => {
        if (!pendingByAccId.has(r.accountId)) pendingByAccId.set(r.accountId, r);
      });

    const totalExpiredAll = scoped.filter((x) => x.status.tier === "expired").length;
    const activeCount = scoped.length - totalExpiredAll;
    const scopeLabel = session && session.mode === "branch" ? session.customerName : session ? session.email : "";
    $("headerSubtitle").textContent =
      `${activeCount} tài khoản còn hiệu lực thuộc nhánh ${scopeLabel} · Cập nhật ${formatTimeOnly(
        state.lastRefreshAt
      )}, tự làm mới mỗi 30 giây.`;

    $("kpiTotal").textContent = String(scoped.length);
    $("kpiUrgent").textContent = String(
      scoped.filter((x) => x.status.tier === "urgent" || x.status.tier === "expired").length
    );
    $("myReqCount").textContent = String(myRequests.length);

    document.querySelectorAll("[data-svc-count]").forEach((el) => {
      const k = el.getAttribute("data-svc-count");
      el.textContent = String(svcCounts[k] || 0);
    });

    document.querySelectorAll("[data-count]").forEach((el) => {
      const key = el.getAttribute("data-count");
      el.textContent = String(counts[key] || 0);
    });

    $("visibleCount").textContent = `${filtered.length} tài khoản đang hiển thị`;

    const grid = $("cardsGrid");
    const empty = $("emptyState");
    if (filtered.length === 0) {
      grid.innerHTML = "";
      empty.classList.remove("hidden");
      return;
    }

    empty.classList.add("hidden");
    grid.innerHTML = filtered
      .map(({ acc, status }) => buildCardHtml(acc, status, pendingByAccId.get(acc.id)))
      .join("");
  }

  function buildCardHtml(acc, status, pendingReq) {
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
    const noteText = acc.note ? escapeHtml(acc.note) : "Không có ghi chú thêm";
    const noteClass = acc.note ? "note-box readonly" : "note-box readonly is-empty";

    const pendingBanner = pendingReq
      ? `<div class="pending-req-pill">Đã gửi yêu cầu +${pendingReq.requestedDays} ngày (Chờ duyệt)</div>`
      : "";

    return `
      <article class="account-card status-${status.tier}" data-id="${escapeHtml(acc.id)}">
        <div class="card-head">
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            <span class="service-badge svc-${svc.key}">${svc.badge}</span>
            <span class="tier-badge tier-${tier}">${tierText}</span>
            <span class="card-micro-label">${customerDisplay}</span>
          </div>
          <span class="status-badge badge-${status.tier}" data-role="badge">${status.badgeText}</span>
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
            <span class="card-micro-label">GIÁ GIA HẠN (${priceInfo.periodLabel})</span>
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

        <div class="${noteClass}">
          <span class="note-text">${noteText}</span>
        </div>

        ${pendingBanner}

        <div class="card-action-row">
          <button type="button" class="card-renew-btn" data-action="request-renew" data-id="${escapeHtml(acc.id)}">
            ${pendingReq ? "GỬI LẠI YÊU CẦU" : "YÊU CẦU GIA HẠN"}
          </button>
          <button type="button" class="card-zalo-btn" data-action="zalo-card" data-id="${escapeHtml(acc.id)}" title="Chép thông tin Gmail & mở Zalo shop">
            Zalo
          </button>
        </div>
      </article>
    `;
  }

  function tickLiveCountdowns() {
    const now = Date.now();
    const clockEl = $("footerClock");
    if (clockEl) {
      clockEl.textContent = "Giờ hệ thống: " + formatDateTime(now) + ":" + pad2(new Date(now).getSeconds());
    }

    const session = Store.getCustomerSession();
    if (!session) return;

    const cards = document.querySelectorAll("#cardsGrid .account-card");
    if (!cards.length) return;

    const accountsById = new Map(Store.loadAccounts().map((a) => [a.id, a]));
    let needsTierRerender = false;

    cards.forEach((card) => {
      const acc = accountsById.get(card.getAttribute("data-id"));
      if (!acc) return;

      const status = Store.computeStatus(acc, now);
      if (!card.classList.contains("status-" + status.tier)) needsTierRerender = true;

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

    if (needsTierRerender) renderDashboard();
  }

  function updateRequestPricePreview() {
    const acc = Store.loadAccounts().find((a) => a.id === $("reqAccountId").value);
    if (!acc) return;
    const svc = Store.getServiceMeta(acc.service);
    const tier = Store.getAccountTier(acc);
    const days = Math.max(1, Number($("reqDaysInput").value) || 30);
    const amount = Store.computePriceForDays(tier, days, acc.customPrice, svc.key);
    const label = tier === "ctv" ? "Giá CTV" : "Giá Khách lẻ";
    $("reqPricePreview").innerHTML = `
      <span>Chi phí ${svc.label} (${label} · ${days} ngày):</span>
      <strong>${Store.formatVnd(amount)}</strong>
    `;
  }

  function openRequestModal(id) {
    const acc = Store.loadAccounts().find((a) => a.id === id);
    if (!acc) return;

    const customer = Store.loadCustomers().find((c) => c.id === acc.customerId);
    const svc = Store.getServiceMeta(acc.service);
    const tier = Store.getAccountTier(acc);
    const defaultDays = Store.getDefaultPackageDays(acc);
    const zoomFeatureHint = svc.key === "zoom" ? " · Zoom Pro 100 người, 30h (nâng chính chủ)" : "";
    $("reqAccountId").value = acc.id;
    $("reqEmailDisplay").textContent = `[${svc.badge}] ${acc.email}`;
    $("reqCurrentInfo").textContent =
      `Khách hàng: ${acc.customerName || "Khách lẻ"} (${tier === "ctv" ? "CTV" : "Khách lẻ"}) · Hạn: ${formatDateTime(acc.expiresAt)}${zoomFeatureHint}`;
    $("reqDaysInput").value = String(defaultDays);
    $("reqContact").value = customer && customer.contact ? customer.contact : "";
    $("reqNote").value = "";

    document.querySelectorAll("#quickReqDays .chip-btn").forEach((b) => {
      const d = Number(b.getAttribute("data-days"));
      const p = Store.computePriceForDays(tier, d, acc.customPrice, svc.key);
      const dayLabel =
        d === 365 ? "1 năm" : d === 180 ? "6 tháng" : d === 90 ? "3 tháng" : d === 30 ? "1 tháng" : `${d}n`;
      b.textContent = `+${dayLabel} · ${Store.formatVnd(p)}`;
      b.classList.toggle("active", d === defaultDays);
    });
    updateRequestPricePreview();
    openModal("requestModal");
  }

  function openMyRequestsModal() {
    const { scoped } = getScopedFilteredAccounts();
    const scopedIds = new Set(scoped.map(({ acc }) => acc.id));
    const list = Store.loadRequests().filter((r) => scopedIds.has(r.accountId));
    const container = $("myRequestsList");
    const statusLabel = {
      pending: { text: "Chờ Admin duyệt", cls: "badge-soon" },
      approved: { text: "Đã duyệt gia hạn", cls: "badge-safe" },
      rejected: { text: "Đã đóng", cls: "badge-expired" },
    };

    if (list.length === 0) {
      container.innerHTML =
        '<p class="hint-text" style="text-align:center;padding:24px 0;">Nhánh của bạn chưa gửi yêu cầu gia hạn nào.</p>';
    } else {
      container.innerHTML = list
        .map((r) => {
          const st = statusLabel[r.status] || statusLabel.pending;
          return `
            <div class="history-item">
              <div>
                <strong>${escapeHtml(r.email)}</strong> (+${r.requestedDays} ngày)
                <div class="history-meta">${escapeHtml(r.contactInfo || "")} · ${formatDateTime(r.createdAt)}</div>
                ${r.note ? `<div class="history-meta">${escapeHtml(r.note)}</div>` : ""}
              </div>
              <span class="status-badge ${st.cls}">${st.text}</span>
            </div>
          `;
        })
        .join("");
    }
    openModal("myRequestsModal");
  }

  function switchGateMode(mode) {
    state.gateMode = mode;
    $("gateError").classList.add("hidden");
    document.querySelectorAll(".gate-mode-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-gate-mode") === mode);
    });
    $("branchLoginForm").classList.toggle("hidden", mode !== "branch");
    $("emailCheckForm").classList.toggle("hidden", mode !== "email");
  }

  function bindEvents() {
    // Gate mode switch
    document.querySelectorAll(".gate-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchGateMode(btn.getAttribute("data-gate-mode")));
    });

    // Branch login
    $("branchLoginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const session = Store.loginCustomerBranch(
        $("custLoginUser").value,
        $("custLoginPass").value
      );
      if (!session) {
        $("gateError").textContent = "Tài khoản nhánh hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.";
        $("gateError").classList.remove("hidden");
        return;
      }
      $("gateError").classList.add("hidden");
      $("custLoginPass").value = "";
      syncSessionView();
      showToast(`Chào ${session.customerName}! Đã mở nhánh Gmail của bạn.`, "success");
    });

    // Exact email check
    $("emailCheckForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const res = Store.startExactEmailSession($("checkExactEmail").value);
      if (!res || !res.found) {
        $("gateError").textContent =
          `Không tìm thấy Gmail "${$("checkExactEmail").value.trim()}" trong hệ thống.`;
        $("gateError").classList.remove("hidden");
        return;
      }
      $("gateError").classList.add("hidden");
      syncSessionView();
      showToast(`Đang hiển thị thời hạn cho ${res.session.email}`, "success");
    });

    // Customer logout
    $("btnCustLogout").addEventListener("click", () => {
      Store.logoutCustomer();
      state.search = "";
      $("searchInput").value = "";
      state.filter = "all";
      state.serviceFilter = "all";
      document.querySelectorAll("#custServiceTabs .service-tab-btn").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-service") === "all");
      });
      document.querySelectorAll("#statusFilterGroup .filter-pill").forEach((p) => {
        p.classList.toggle("active", p.getAttribute("data-filter") === "all");
      });
      syncSessionView();
    });

    // Customer service branch tabs
    document.querySelectorAll("#custServiceTabs .service-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#custServiceTabs .service-tab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.serviceFilter = btn.getAttribute("data-service");
        renderDashboard();
      });
    });

    // Dashboard controls
    $("btnMyRequests").addEventListener("click", openMyRequestsModal);
    $("btnRefreshNow").addEventListener("click", () => {
      state.lastRefreshAt = Date.now();
      renderDashboard();
      showToast("Đã cập nhật thời hạn mới nhất.", "success");
    });

    $("searchInput").addEventListener("input", (e) => {
      state.search = e.target.value;
      $("btnClearSearch").classList.toggle("hidden", !state.search);
      renderDashboard();
    });

    $("btnClearSearch").addEventListener("click", () => {
      state.search = "";
      $("searchInput").value = "";
      $("btnClearSearch").classList.add("hidden");
      renderDashboard();
    });

    document.querySelectorAll(".sort-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".sort-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.sort = btn.getAttribute("data-sort");
        renderDashboard();
      });
    });

    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        document.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        state.filter = pill.getAttribute("data-filter");
        renderDashboard();
      });
    });

    $("cardsGrid").addEventListener("click", (e) => {
      const target = e.target.closest("[data-action]");
      if (!target) return;
      const action = target.getAttribute("data-action");
      if (action === "copy") {
        const email = target.getAttribute("data-email");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(email).then(() => showToast(`Đã chép: ${email}`, "success"));
        } else {
          showToast(email);
        }
      } else if (action === "request-renew") {
        openRequestModal(target.getAttribute("data-id"));
      } else if (action === "zalo-card") {
        openZaloForAccount(target.getAttribute("data-id"));
      }
    });

    $("quickReqDays").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-days]");
      if (!btn) return;
      $("reqDaysInput").value = btn.getAttribute("data-days");
      document.querySelectorAll("#quickReqDays .chip-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      updateRequestPricePreview();
    });

    $("reqDaysInput").addEventListener("input", () => {
      const v = $("reqDaysInput").value;
      document.querySelectorAll("#quickReqDays .chip-btn").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-days") === v);
      });
      updateRequestPricePreview();
    });

    $("requestForm").addEventListener("submit", (e) => {
      e.preventDefault();
      handleSubmitRenewal(false);
    });

    $("btnSubmitAndZalo").addEventListener("click", () => {
      if (!$("requestForm").reportValidity()) return;
      handleSubmitRenewal(true);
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

  function syncContactWidgets() {
    const cfg = Store.getContactConfig();
    const hasZalo = Boolean(cfg.zaloUrl);
    const fab = $("zaloFloatingBtn");
    const topBtn = $("zaloTopBtn");
    if (fab) {
      fab.classList.toggle("hidden", !hasZalo);
      if (hasZalo) {
        fab.href = cfg.zaloUrl;
        $("zaloFabLabel").textContent = cfg.zaloLabel || "Nhắn Zalo hỗ trợ";
      }
    }
    if (topBtn) {
      topBtn.classList.toggle("hidden", !hasZalo);
      if (hasZalo) {
        topBtn.href = cfg.zaloUrl;
        topBtn.textContent = cfg.zaloLabel || "Nhắn Zalo hỗ trợ";
      }
    }
  }

  function openZaloWithMessage(msgText, targetUrl) {
    const cfg = Store.getContactConfig();
    const url = targetUrl || cfg.zaloUrl;
    if (!url) {
      showToast("Admin chưa cấu hình số/link Zalo nhận tin.", "error");
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText && msgText) {
      navigator.clipboard.writeText(msgText).catch(() => {});
    }
    showToast("Đã chép sẵn tin nhắn — chỉ cần Dán (Ctrl+V) vào Zalo!", "success");
    window.open(url, "_blank", "noopener");
  }

  function openZaloForAccount(accountId) {
    const acc = Store.loadAccounts().find((a) => a.id === accountId);
    if (!acc) return;
    const svc = Store.getServiceMeta(acc.service);
    const msg =
      `Chào shop, mình cần kiểm tra/gia hạn ${svc.label}: ${acc.email}` +
      ` | Nhánh: ${acc.customerName || "Khách lẻ"}` +
      (acc.orderCode ? ` | Mã đơn: ${acc.orderCode}` : "") +
      ` | Hạn hiện tại: ${formatDateTime(acc.expiresAt)}. Nhờ shop hỗ trợ giúp nhé!`;
    openZaloWithMessage(msg);
  }

  function handleSubmitRenewal(openZaloAfter) {
    const req = Store.submitRenewalRequest({
      accountId: $("reqAccountId").value,
      requestedDays: Number($("reqDaysInput").value) || 30,
      contactInfo: $("reqContact").value.trim(),
      note: $("reqNote").value.trim(),
    });
    closeModal("requestModal");
    renderDashboard();
    const svc = Store.getServiceMeta(req.service);
    if (openZaloAfter) {
      const tierLabel = req.tier === "ctv" ? "CTV" : "Khách lẻ";
      const msg =
        `Chào shop, mình cần gia hạn ${svc.label}: ${req.email}` +
        ` | Luồng: ${tierLabel}` +
        ` | Gói: +${req.requestedDays} ngày (${Store.formatVnd(req.estimatedPrice)})` +
        (req.contactInfo ? ` | Liên hệ: ${req.contactInfo}` : "") +
        (req.note ? ` | Ghi chú: ${req.note}` : "");
      openZaloWithMessage(msg);
    } else {
      showToast(
        `Đã gửi yêu cầu ${svc.label} +${req.requestedDays} ngày (${Store.formatVnd(req.estimatedPrice)})!`,
        "success"
      );
    }
  }

  function init() {
    syncContactWidgets();
    bindEvents();
    syncSessionView();
    tickLiveCountdowns();

    setInterval(tickLiveCountdowns, 1000);
    setInterval(() => {
      if (Store.getCustomerSession()) {
        state.lastRefreshAt = Date.now();
        renderDashboard();
      }
    }, 30000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
