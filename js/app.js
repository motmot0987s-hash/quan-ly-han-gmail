/**
 * UI Controller for Gmail Expiry Tracker.
 */
(function () {
  "use strict";

  const Store = window.GmailStore;

  const state = {
    search: "",
    filter: "all", // all | urgent | soon | safe | expired
    sort: "soonest", // soonest | newest
    lastRefreshAt: Date.now(),
  };

  // DOM helpers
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

  function showToast(message, type) {
    const container = $("toastContainer");
    const el = document.createElement("div");
    el.className = "toast" + (type ? " " + type : "");
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 2800);
  }

  function openModal(id) {
    $(id).classList.remove("hidden");
  }

  function closeModal(id) {
    $(id).classList.add("hidden");
  }

  function getFilteredAndSorted() {
    const now = Date.now();
    const all = Store.loadAccounts().map((acc) => ({
      acc,
      status: Store.computeStatus(acc, now),
    }));

    const counts = {
      all: all.length,
      urgent: 0,
      soon: 0,
      safe: 0,
      expired: 0,
    };

    all.forEach(({ status }) => {
      counts[status.tier] = (counts[status.tier] || 0) + 1;
    });

    const query = state.search.trim().toLowerCase();
    const filtered = all.filter(({ acc, status }) => {
      if (state.filter !== "all" && status.tier !== state.filter) {
        return false;
      }
      if (!query) return true;
      return (
        acc.email.toLowerCase().includes(query) ||
        (acc.orderCode || "").toLowerCase().includes(query) ||
        (acc.note || "").toLowerCase().includes(query)
      );
    });

    filtered.sort((a, b) => {
      if (state.sort === "newest") {
        return (b.acc.createdAt || 0) - (a.acc.createdAt || 0);
      }
      // soonest: expired first, then smallest remaining ms
      return a.acc.expiresAt - b.acc.expiresAt;
    });

    return { all, filtered, counts };
  }

  function renderDashboard() {
    const now = Date.now();
    const { all, filtered, counts } = getFilteredAndSorted();

    // Update header KPIs
    const activeCount = all.length - counts.expired;
    $("headerSubtitle").textContent =
      `${activeCount} tài khoản còn hiệu lực / ${all.length} đang theo dõi · Cập nhật ${formatTimeOnly(
        state.lastRefreshAt
      )}, tự làm mới mỗi 30 giây.`;

    $("kpiTotal").textContent = String(counts.all);
    $("kpiUrgent").textContent = String(counts.urgent + counts.expired);
    $("kpiSoon").textContent = String(counts.soon);
    $("kpiSafe").textContent = String(counts.safe);

    // Filter pill counts
    document.querySelectorAll("[data-count]").forEach((el) => {
      const key = el.getAttribute("data-count");
      el.textContent = String(counts[key] || 0);
    });

    $("visibleCount").textContent = `${filtered.length} tài khoản đang hiển thị`;

    // Demo banner
    if (Store.hasDemoAccounts()) {
      $("demoBanner").classList.remove("hidden");
    } else {
      $("demoBanner").classList.add("hidden");
    }

    const grid = $("cardsGrid");
    const empty = $("emptyState");

    if (filtered.length === 0) {
      grid.innerHTML = "";
      empty.classList.remove("hidden");
      $("emptyMessage").textContent =
        all.length === 0
          ? 'Danh sách đang trống. Bấm "+ Thêm Gmail" hoặc "Nhập nhanh" để thêm tài khoản mới.'
          : "Không tìm thấy tài khoản nào khớp từ khóa hoặc bộ lọc hiện tại.";
      return;
    }

    empty.classList.add("hidden");
    grid.innerHTML = filtered
      .map(({ acc, status }) => buildCardHtml(acc, status, now))
      .join("");
  }

  function buildCardHtml(acc, status) {
    const hmsText =
      status.tier === "expired"
        ? "QUÁ HẠN"
        : `${pad2(status.hours)}:${pad2(status.minutes)}:${pad2(status.seconds)}`;
    const hmsClass = status.tier === "expired" ? "clock-hms expired" : "clock-hms";
    const orderDisplay = acc.orderCode ? escapeHtml(acc.orderCode) : "—";
    const noteText = acc.note
      ? escapeHtml(acc.note)
      : "Chưa có ghi chú — bấm để nốt thông tin";
    const noteClass = acc.note ? "note-box" : "note-box is-empty";

    return `
      <article class="account-card status-${status.tier}" data-id="${escapeHtml(acc.id)}">
        <div class="card-head">
          <span class="card-micro-label">EMAIL SỬ DỤNG</span>
          <div class="card-head-right">
            <span class="status-badge badge-${status.tier}" data-role="badge">${status.badgeText}</span>
            <div class="icon-actions">
              <button type="button" class="icon-btn edit" data-action="edit" data-id="${escapeHtml(acc.id)}" title="Sửa thông tin & ghi chú">✎</button>
              <button type="button" class="icon-btn del" data-action="delete" data-id="${escapeHtml(acc.id)}" title="Xóa tài khoản">&times;</button>
            </div>
          </div>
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
            <span class="card-micro-label">MÃ ĐƠN / NHÓM</span>
            <span class="meta-val">${orderDisplay}</span>
          </div>
        </div>

        <div class="${noteClass}" data-action="edit" data-id="${escapeHtml(acc.id)}" title="Bấm để sửa ghi chú">
          <span class="note-text">${noteText}</span>
        </div>

        <button type="button" class="card-renew-btn" data-action="renew" data-id="${escapeHtml(acc.id)}">
          GIA HẠN
        </button>
      </article>
    `;
  }

  /**
   * Tick live countdown text every 1s without destroying hovered/focused elements.
   */
  function tickLiveCountdowns() {
    const now = Date.now();
    $("footerClock").textContent = "Giờ hệ thống: " + formatDateTime(now) + ":" + pad2(new Date(now).getSeconds());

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

    if (needsTierRerender) {
      renderDashboard();
    }
  }

  // Modal helpers: Add / Edit
  function openAddModal() {
    $("accountModalTitle").textContent = "Thêm tài khoản Gmail mới";
    $("btnSaveAccount").textContent = "Thêm tài khoản";
    $("fieldId").value = "";
    $("fieldEmail").value = "";
    $("fieldDays").value = "30";
    $("fieldTotalDays").value = "30";
    $("fieldOrderCode").value = "";
    $("fieldNote").value = "";
    $("fieldExpiresAt").value = toDatetimeLocalValue(Date.now() + 30 * Store.DAY_MS);
    syncQuickDayChips("quickAddDays", 30);
    openModal("accountModal");
    setTimeout(() => $("fieldEmail").focus(), 40);
  }

  function openEditModal(id) {
    const acc = Store.loadAccounts().find((a) => a.id === id);
    if (!acc) return;

    const remainingDays = Math.max(0, Math.ceil((acc.expiresAt - Date.now()) / Store.DAY_MS));
    $("accountModalTitle").textContent = "Chỉnh sửa Gmail & Ghi chú";
    $("btnSaveAccount").textContent = "Lưu thay đổi";
    $("fieldId").value = acc.id;
    $("fieldEmail").value = acc.email;
    $("fieldDays").value = String(remainingDays);
    $("fieldTotalDays").value = String(acc.totalDays || 30);
    $("fieldOrderCode").value = acc.orderCode || "";
    $("fieldNote").value = acc.note || "";
    $("fieldExpiresAt").value = toDatetimeLocalValue(acc.expiresAt);
    syncQuickDayChips("quickAddDays", remainingDays);
    openModal("accountModal");
  }

  function syncQuickDayChips(groupId, activeDays) {
    document.querySelectorAll(`#${groupId} .chip-btn`).forEach((btn) => {
      const val = Number(btn.getAttribute("data-days"));
      btn.classList.toggle("active", val === Number(activeDays));
    });
  }

  // Modal helpers: Quick Renew
  function openRenewModal(id) {
    const acc = Store.loadAccounts().find((a) => a.id === id);
    if (!acc) return;

    $("renewId").value = acc.id;
    $("renewEmailDisplay").textContent = acc.email;
    $("renewCurrentExpiry").textContent = "Hết hạn hiện tại: " + formatDateTime(acc.expiresAt);
    $("renewDaysInput").value = "30";
    $("renewMode").value = acc.expiresAt <= Date.now() ? "from_now" : "extend";
    $("renewOrderCode").value = "";
    $("renewNote").value = acc.note || "";
    syncQuickDayChips("quickRenewDays", 30);
    updateRenewPreview();
    openModal("renewModal");
  }

  function updateRenewPreview() {
    const id = $("renewId").value;
    const acc = Store.loadAccounts().find((a) => a.id === id);
    if (!acc) return;

    const days = Math.max(1, Number($("renewDaysInput").value) || 30);
    const mode = $("renewMode").value;
    const now = Date.now();
    const baseMs = mode === "from_now" || acc.expiresAt <= now ? now : acc.expiresAt;
    const nextMs = baseMs + days * Store.DAY_MS;
    $("renewPreview").innerHTML = `Hạn mới dự kiến: <strong>${formatDateTime(nextMs)}</strong> (+${days} ngày)`;
  }

  // Bulk import parser
  function parseBulkLines(text, fallbackDays) {
    const lines = String(text || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed = [];
    lines.forEach((line) => {
      const parts = line.split(/[|;\t]+/).map((p) => p.trim());
      const email = parts[0] || "";
      if (!email.includes("@")) return;
      const daysVal = parts[1] ? Number(parts[1]) : fallbackDays;
      const days = Number.isFinite(daysVal) && daysVal > 0 ? Math.round(daysVal) : fallbackDays;
      const orderCode = parts[2] || "";
      const note = parts.slice(3).join(" - ") || "";
      parsed.push({ email, days, orderCode, note });
    });

    return parsed;
  }

  function updateBulkPreview() {
    const fallbackDays = Math.max(1, Number($("bulkDefaultDays").value) || 30);
    const list = parseBulkLines($("bulkText").value, fallbackDays);
    $("bulkSummary").textContent =
      list.length > 0
        ? `Nhận diện ${list.length} tài khoản hợp lệ sẵn sàng thêm.`
        : "Chưa có dòng Gmail hợp lệ nào.";
  }

  // History modal
  function openHistoryModal() {
    const list = Store.loadHistory();
    const container = $("historyList");
    if (list.length === 0) {
      container.innerHTML =
        '<p class="hint-text" style="text-align:center;padding:24px 0;">Chưa có lịch sử gia hạn hay thay đổi nào.</p>';
    } else {
      container.innerHTML = list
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
    openModal("historyModal");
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
    const header = ["Email", "Trang thai", "Ngay con lai", "Ngay het han", "Ma don", "Ghi chu"];
    const now = Date.now();
    const csvLines = [header.join(",")].concat(
      rows.map((acc) => {
        const st = Store.computeStatus(acc, now);
        return [
          acc.email,
          st.badgeText,
          st.days,
          formatDateTime(acc.expiresAt),
          acc.orderCode || "",
          acc.note || "",
        ]
          .map((v) => '"' + String(v).replace(/"/g, '""') + '"')
          .join(",");
      })
    );
    const bom = "\uFEFF";
    downloadFile(
      `gmail-thoi-han-${new Date().toISOString().slice(0, 10)}.csv`,
      bom + csvLines.join("\n"),
      "text/csv;charset=utf-8;"
    );
    showToast("Đã xuất bảng CSV!", "success");
  }

  function bindEvents() {
    // Header actions
    $("btnAddSingle").addEventListener("click", openAddModal);
    $("btnEmptyAdd").addEventListener("click", openAddModal);
    $("btnBulkImport").addEventListener("click", () => {
      $("bulkText").value = "";
      updateBulkPreview();
      openModal("bulkModal");
    });
    $("btnHistory").addEventListener("click", openHistoryModal);
    $("btnBackup").addEventListener("click", () => openModal("backupModal"));

    $("btnRefreshNow").addEventListener("click", () => {
      state.lastRefreshAt = Date.now();
      renderDashboard();
      showToast("Đã làm mới thời hạn các tài khoản.", "success");
    });

    $("btnClearDemo").addEventListener("click", () => {
      Store.clearDemoAccounts();
      state.lastRefreshAt = Date.now();
      renderDashboard();
      showToast("Đã xóa dữ liệu mẫu. Bạn có thể thêm Gmail thật ngay!", "success");
    });

    // Search & Filters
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

    // Delegated card actions
    $("cardsGrid").addEventListener("click", (e) => {
      const target = e.target.closest("[data-action]");
      if (!target) return;
      const action = target.getAttribute("data-action");
      const id = target.getAttribute("data-id");

      if (action === "copy") {
        const email = target.getAttribute("data-email");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(email).then(() => {
            showToast(`Đã chép: ${email}`, "success");
          });
        } else {
          showToast(email);
        }
      } else if (action === "edit") {
        openEditModal(id);
      } else if (action === "renew") {
        openRenewModal(id);
      } else if (action === "delete") {
        const acc = Store.loadAccounts().find((a) => a.id === id);
        if (acc && confirm(`Xóa tài khoản ${acc.email} khỏi danh sách?`)) {
          Store.deleteAccount(id);
          renderDashboard();
          showToast(`Đã xóa ${acc.email}`);
        }
      }
    });

    // Close modals
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close")));
    });
    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.add("hidden");
      });
    });

    // Add / Edit form bidirectional sync
    $("fieldDays").addEventListener("input", () => {
      const days = Math.max(0, Number($("fieldDays").value) || 0);
      $("fieldExpiresAt").value = toDatetimeLocalValue(Date.now() + days * Store.DAY_MS);
      if (days >= 1 && !$("fieldId").value) {
        $("fieldTotalDays").value = String(days);
      }
      syncQuickDayChips("quickAddDays", days);
    });

    $("fieldExpiresAt").addEventListener("change", () => {
      const targetMs = new Date($("fieldExpiresAt").value).getTime();
      if (Number.isFinite(targetMs)) {
        const days = Math.max(0, Math.ceil((targetMs - Date.now()) / Store.DAY_MS));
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
      const email = $("fieldEmail").value.trim();
      const expiresMs = new Date($("fieldExpiresAt").value).getTime();
      const totalDays = Math.max(1, Number($("fieldTotalDays").value) || 30);
      const orderCode = $("fieldOrderCode").value.trim();
      const note = $("fieldNote").value.trim();

      if (!email || !Number.isFinite(expiresMs)) {
        showToast("Vui lòng nhập đúng email và ngày hết hạn.", "error");
        return;
      }

      if (id) {
        Store.updateAccount(id, { email, expiresAt: expiresMs, totalDays, orderCode, note });
        showToast(`Đã cập nhật ${email}`, "success");
      } else {
        Store.addAccount({ email, expiresAt: expiresMs, totalDays, orderCode, note });
        showToast(`Đã thêm ${email}`, "success");
      }

      closeModal("accountModal");
      state.lastRefreshAt = Date.now();
      renderDashboard();
    });

    // Quick Renew interactions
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
      const id = $("renewId").value;
      const days = Math.max(1, Number($("renewDaysInput").value) || 30);
      const mode = $("renewMode").value;
      const orderCode = $("renewOrderCode").value.trim();
      const note = $("renewNote").value.trim();

      const updated = Store.renewAccount(id, { days, mode, orderCode, note });
      closeModal("renewModal");
      if (updated) {
        renderDashboard();
        showToast(`Đã gia hạn +${days} ngày cho ${updated.email}`, "success");
      }
    });

    // Bulk import
    $("bulkText").addEventListener("input", updateBulkPreview);
    $("bulkDefaultDays").addEventListener("input", updateBulkPreview);
    $("bulkForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const fallbackDays = Math.max(1, Number($("bulkDefaultDays").value) || 30);
      const items = parseBulkLines($("bulkText").value, fallbackDays);
      if (items.length === 0) {
        showToast("Chưa có dòng Gmail hợp lệ nào để thêm.", "error");
        return;
      }
      Store.bulkAddAccounts(items);
      closeModal("bulkModal");
      renderDashboard();
      showToast(`Đã thêm ${items.length} tài khoản Gmail!`, "success");
    });

    // History clear
    $("btnClearHistory").addEventListener("click", () => {
      Store.clearHistory();
      openHistoryModal();
      showToast("Đã xóa nhật ký lịch sử.");
    });

    // Backup export / import
    $("btnExportJson").addEventListener("click", () => {
      downloadFile(
        `gmail-thoi-han-${new Date().toISOString().slice(0, 10)}.json`,
        Store.exportJsonPayload(),
        "application/json"
      );
      showToast("Đã tải file sao lưu JSON!", "success");
    });

    $("btnExportCsv").addEventListener("click", exportCsv);

    $("importFileInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = Store.importJsonPayload(String(reader.result || ""));
          closeModal("backupModal");
          renderDashboard();
          showToast(`Đã khôi phục ${imported.length} tài khoản!`, "success");
        } catch (err) {
          showToast("File JSON không hợp lệ: " + err.message, "error");
        }
        e.target.value = "";
      };
      reader.readAsText(file);
    });
  }

  function init() {
    bindEvents();
    renderDashboard();
    tickLiveCountdowns();

    // Update HH:MM:SS every 1 second
    setInterval(tickLiveCountdowns, 1000);

    // Auto refresh summary timestamps every 30 seconds (matching header notice)
    setInterval(() => {
      state.lastRefreshAt = Date.now();
      renderDashboard();
    }, 30000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
