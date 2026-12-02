/**
 * Customer Portal Controller (index.html)
 * Clean read + lookup + live countdown + renewal request workflow.
 */
(function () {
  "use strict";

  const Store = window.GmailStore;

  const state = {
    search: "",
    customerFilter: "all",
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

  function populateCustomerFilter() {
    const select = $("customerFilter");
    const current = state.customerFilter;
    const customers = Store.loadCustomers();
    const namesFromAccounts = new Set(
      Store.loadAccounts().map((a) => a.customerName || "Khách lẻ")
    );
    customers.forEach((c) => namesFromAccounts.add(c.name));

    const options = ['<option value="all">Tất cả khách hàng</option>'];
    Array.from(namesFromAccounts)
      .sort((a, b) => a.localeCompare(b, "vi"))
      .forEach((name) => {
        options.push(`<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`);
      });

    select.innerHTML = options.join("");
    if (Array.from(select.options).some((o) => o.value === current)) {
      select.value = current;
    } else {
      state.customerFilter = "all";
      select.value = "all";
    }
  }

  function getFilteredAndSorted() {
    const now = Date.now();
    const allAccounts = Store.loadAccounts().map((acc) => ({
      acc,
      status: Store.computeStatus(acc, now),
    }));

    const scopedByCustomer =
      state.customerFilter === "all"
        ? allAccounts
        : allAccounts.filter(({ acc }) => (acc.customerName || "Khách lẻ") === state.customerFilter);

    const counts = { all: scopedByCustomer.length, urgent: 0, soon: 0, safe: 0, expired: 0 };
    scopedByCustomer.forEach(({ status }) => {
      counts[status.tier] = (counts[status.tier] || 0) + 1;
    });

    const query = state.search.trim().toLowerCase();
    const filtered = scopedByCustomer.filter(({ acc, status }) => {
      if (state.filter !== "all" && status.tier !== state.filter) return false;
      if (!query) return true;
      return (
        acc.email.toLowerCase().includes(query) ||
        (acc.orderCode || "").toLowerCase().includes(query) ||
        (acc.customerName || "").toLowerCase().includes(query) ||
        (acc.note || "").toLowerCase().includes(query)
      );
    });

    filtered.sort((a, b) => {
      if (state.sort === "newest") {
        return (b.acc.createdAt || 0) - (a.acc.createdAt || 0);
      }
      return a.acc.expiresAt - b.acc.expiresAt;
    });

    return { all: scopedByCustomer, filtered, counts };
  }

  function renderDashboard() {
    populateCustomerFilter();
    const { all, filtered, counts } = getFilteredAndSorted();
    const pendingRequests = Store.loadRequests().filter((r) => r.status === "pending");
    const pendingByAccId = new Map();
    pendingRequests.forEach((r) => {
      if (!pendingByAccId.has(r.accountId)) pendingByAccId.set(r.accountId, r);
    });

    const activeCount = all.length - counts.expired;
    $("headerSubtitle").textContent =
      `${activeCount} tài khoản còn hiệu lực / ${all.length} đang theo dõi · Cập nhật ${formatTimeOnly(
        state.lastRefreshAt
      )}, tự làm mới mỗi 30 giây.`;

    $("kpiTotal").textContent = String(counts.all);
    $("kpiUrgent").textContent = String(counts.urgent + counts.expired);
    $("kpiSoon").textContent = String(counts.soon);
    $("kpiSafe").textContent = String(counts.safe);
    $("myReqCount").textContent = String(Store.loadRequests().length);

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
    const noteText = acc.note ? escapeHtml(acc.note) : "Không có ghi chú thêm";
    const noteClass = acc.note ? "note-box readonly" : "note-box readonly is-empty";

    const pendingBanner = pendingReq
      ? `<div class="pending-req-pill">Đã gửi yêu cầu +${pendingReq.requestedDays} ngày (Chờ duyệt)</div>`
      : "";

    return `
      <article class="account-card status-${status.tier}" data-id="${escapeHtml(acc.id)}">
        <div class="card-head">
          <span class="card-micro-label">${customerDisplay}</span>
          <span class="status-badge badge-${status.tier}" data-role="badge">${status.badgeText}</span>
        </div>

        <div class="email-row">
          <span class="email-text" data-action="copy" data-email="${escapeHtml(acc.email)}" title="${escapeHtml(acc.email)}">${escapeHtml(acc.email)}</span>
          <button type="button" class="copy-pill" data-action="copy" data-email="${escapeHtml(acc.email)}">Copy</button>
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
            <span class="card-micro-label">MÃ ĐƠN</span>
            <span class="meta-val">${orderDisplay}</span>
          </div>
        </div>

        <div class="${noteClass}">
          <span class="note-text">${noteText}</span>
        </div>

        ${pendingBanner}

        <button type="button" class="card-renew-btn" data-action="request-renew" data-id="${escapeHtml(acc.id)}">
          ${pendingReq ? "GỬI LẠI YÊU CẦU" : "YÊU CẦU GIA HẠN"}
        </button>
      </article>
    `;
  }

  function tickLiveCountdowns() {
    const now = Date.now();
    $("footerClock").textContent =
      "Giờ hệ thống: " + formatDateTime(now) + ":" + pad2(new Date(now).getSeconds());

    const cards = document.querySelectorAll(".account-card");
    if (!cards.length) return;

    const accountsById = new Map(Store.loadAccounts().map((a) => [a.id, a]));
    let needsTierRerender = false;

    cards.forEach((card) => {
      const id = card.getAttribute("data-id");
      const acc = accountsById.get(id);
      if (!acc) return;

      const status = Store.computeStatus(acc, now);
      if (!card.classList.contains("status-" + status.tier)) {
        needsTierRerender = true;
      }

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

  function openRequestModal(id) {
    const acc = Store.loadAccounts().find((a) => a.id === id);
    if (!acc) return;

    const customer = Store.loadCustomers().find((c) => c.id === acc.customerId);
    $("reqAccountId").value = acc.id;
    $("reqEmailDisplay").textContent = acc.email;
    $("reqCurrentInfo").textContent =
      `Khách hàng: ${acc.customerName || "Khách lẻ"} · Hạn hiện tại: ${formatDateTime(acc.expiresAt)}`;
    $("reqDaysInput").value = "30";
    $("reqContact").value = customer && customer.contact ? customer.contact : "";
    $("reqNote").value = "";
    document.querySelectorAll("#quickReqDays .chip-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-days") === "30");
    });
    openModal("requestModal");
  }

  function openMyRequestsModal() {
    const list = Store.loadRequests();
    const container = $("myRequestsList");
    const statusLabel = {
      pending: { text: "Chờ Admin duyệt", cls: "badge-soon" },
      approved: { text: "Đã duyệt gia hạn", cls: "badge-safe" },
      rejected: { text: "Đã đóng", cls: "badge-expired" },
    };

    if (list.length === 0) {
      container.innerHTML =
        '<p class="hint-text" style="text-align:center;padding:24px 0;">Bạn chưa gửi yêu cầu gia hạn nào.</p>';
    } else {
      container.innerHTML = list
        .map((r) => {
          const st = statusLabel[r.status] || statusLabel.pending;
          return `
            <div class="history-item">
              <div>
                <strong>${escapeHtml(r.email)}</strong> (+${r.requestedDays} ngày)
                <div class="history-meta">
                  ${escapeHtml(r.customerName)} · ${escapeHtml(r.contactInfo || "")} · ${formatDateTime(r.createdAt)}
                </div>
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

  function bindEvents() {
    $("btnMyRequests").addEventListener("click", openMyRequestsModal);
    $("btnRefreshNow").addEventListener("click", () => {
      state.lastRefreshAt = Date.now();
      renderDashboard();
      showToast("Đã cập nhật dữ liệu mới nhất.", "success");
    });

    $("customerFilter").addEventListener("change", (e) => {
      state.customerFilter = e.target.value;
      renderDashboard();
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
      }
    });

    $("quickReqDays").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-days]");
      if (!btn) return;
      const days = btn.getAttribute("data-days");
      $("reqDaysInput").value = days;
      document.querySelectorAll("#quickReqDays .chip-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
    });

    $("requestForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const req = Store.submitRenewalRequest({
        accountId: $("reqAccountId").value,
        requestedDays: Number($("reqDaysInput").value) || 30,
        contactInfo: $("reqContact").value.trim(),
        note: $("reqNote").value.trim(),
      });
      closeModal("requestModal");
      renderDashboard();
      showToast(`Đã gửi yêu cầu gia hạn +${req.requestedDays} ngày cho ${req.email}!`, "success");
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

  function init() {
    bindEvents();
    renderDashboard();
    tickLiveCountdowns();

    setInterval(tickLiveCountdowns, 1000);
    setInterval(() => {
      state.lastRefreshAt = Date.now();
      renderDashboard();
    }, 30000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
