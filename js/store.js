/**
 * Store layer for Gmail Expiry Tracker (localStorage + JSON/CSV backup).
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "gmail_expiry_tracker_accounts_v1";
  const HISTORY_KEY = "gmail_expiry_tracker_history_v1";
  const DEMO_FLAG_KEY = "gmail_expiry_tracker_has_demo_v1";
  const DAY_MS = 24 * 60 * 60 * 1000;

  function uid() {
    return "acc_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function createSeedAccounts() {
    const now = Date.now();
    const hour = 60 * 60 * 1000;
    const min = 60 * 1000;

    return [
      {
        id: "demo_1",
        email: "songthao7188@gmail.com",
        expiresAt: now + 1 * hour + 7 * min + 56 * 1000,
        totalDays: 30,
        orderCode: "#1055192",
        note: "Khách chị Thảo - ChatGPT Plus (nhắc gia hạn trước 15h)",
        createdAt: now - 29 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_2",
        email: "minhhuyne024@gmail.com",
        expiresAt: now + 1 * DAY_MS + 3 * hour + 36 * min,
        totalDays: 30,
        orderCode: "#1056337",
        note: "Anh Huy - Gói tháng 30 ngày",
        createdAt: now - 28 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_3",
        email: "huyvnhp84@gmail.com",
        expiresAt: now + 2 * DAY_MS + 3 * hour + 26 * min,
        totalDays: 30,
        orderCode: "#1057323",
        note: "Canva Pro / Drive 2TB - Gia hạn tự động",
        createdAt: now - 27 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_4",
        email: "amberjessica.atx@gmail.com",
        expiresAt: now + 2 * DAY_MS + 6 * hour + 35 * min,
        totalDays: 30,
        orderCode: "#1057486",
        note: "Team Design - Cần xác nhận trước khi hết hạn",
        createdAt: now - 26 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_5",
        email: "laicham.kt@gmail.com",
        expiresAt: now + 2 * DAY_MS + 20 * hour + 34 * min,
        totalDays: 30,
        orderCode: "#1057901",
        note: "Kế toán công ty - Gói tháng",
        createdAt: now - 25 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_6",
        email: "thaoho.pr@gmail.com",
        expiresAt: now + 3 * DAY_MS + 3 * hour + 10 * min,
        totalDays: 30,
        orderCode: "#1058112",
        note: "Team Media - Đã thanh toán cọc kỳ sau",
        createdAt: now - 24 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_7",
        email: "nguyenminh.dev99@gmail.com",
        expiresAt: now + 14 * DAY_MS + 8 * hour + 20 * min,
        totalDays: 30,
        orderCode: "#1059210",
        note: "Gói Cursor Pro / Copilot",
        createdAt: now - 16 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_8",
        email: "quangminh.studio@gmail.com",
        expiresAt: now + 26 * DAY_MS + 11 * hour + 45 * min,
        totalDays: 30,
        orderCode: "#1060045",
        note: "Khách Studio - Gia hạn ngày 28 vừa rồi",
        createdAt: now - 4 * DAY_MS,
        isDemo: true,
      },
    ];
  }

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function loadAccounts() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      const seed = createSeedAccounts();
      saveAccounts(seed);
      localStorage.setItem(DEMO_FLAG_KEY, "1");
      return seed;
    }
    return safeParse(raw, []);
  }

  function saveAccounts(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function loadHistory() {
    return safeParse(localStorage.getItem(HISTORY_KEY), []);
  }

  function saveHistory(list) {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 200)));
  }

  function pushHistory(entry) {
    const list = loadHistory();
    list.unshift({
      id: "hist_" + Date.now().toString(36),
      timestamp: Date.now(),
      ...entry,
    });
    saveHistory(list);
  }

  function clearHistory() {
    saveHistory([]);
  }

  function computeStatus(account, nowMs) {
    const now = nowMs || Date.now();
    const diffMs = account.expiresAt - now;
    const totalDays = Math.max(1, Number(account.totalDays) || 30);
    const totalMs = totalDays * DAY_MS;

    if (diffMs <= 0) {
      return {
        tier: "expired",
        badgeText: "ĐÃ HẾT HẠN",
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0,
        pct: 0,
        diffMs,
      };
    }

    const totalSeconds = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pct = Math.min(100, Math.max(0, Math.round((diffMs / totalMs) * 100)));

    let tier = "safe";
    let badgeText = "CÒN HẠN";
    if (days < 1) {
      tier = "urgent";
      badgeText = "CẦN XỬ LÝ";
    } else if (days <= 2) {
      tier = "soon";
      badgeText = "SẮP HẾT HẠN";
    }

    return { tier, badgeText, days, hours, minutes, seconds, pct, diffMs };
  }

  function addAccount(payload) {
    const list = loadAccounts();
    const item = {
      id: uid(),
      email: String(payload.email || "").trim(),
      expiresAt: Number(payload.expiresAt),
      totalDays: Math.max(1, Number(payload.totalDays) || 30),
      orderCode: String(payload.orderCode || "").trim(),
      note: String(payload.note || "").trim(),
      createdAt: Date.now(),
      isDemo: false,
    };
    list.push(item);
    saveAccounts(list);
    pushHistory({
      action: "Thêm mới",
      email: item.email,
      detail: `Hạn ${item.totalDays} ngày${item.orderCode ? " (" + item.orderCode + ")" : ""}`,
    });
    return item;
  }

  function updateAccount(id, payload) {
    const list = loadAccounts();
    const idx = list.findIndex((a) => a.id === id);
    if (idx === -1) return null;

    const current = list[idx];
    const updated = {
      ...current,
      email: String(payload.email || current.email).trim(),
      expiresAt: Number(payload.expiresAt || current.expiresAt),
      totalDays: Math.max(1, Number(payload.totalDays) || current.totalDays || 30),
      orderCode: String(payload.orderCode !== undefined ? payload.orderCode : current.orderCode).trim(),
      note: String(payload.note !== undefined ? payload.note : current.note).trim(),
      isDemo: false,
    };
    list[idx] = updated;
    saveAccounts(list);
    pushHistory({
      action: "Cập nhật",
      email: updated.email,
      detail: updated.note || "Đã sửa thông tin tài khoản",
    });
    return updated;
  }

  function deleteAccount(id) {
    const list = loadAccounts();
    const target = list.find((a) => a.id === id);
    const next = list.filter((a) => a.id !== id);
    saveAccounts(next);
    if (target) {
      pushHistory({
        action: "Xóa",
        email: target.email,
        detail: "Đã xóa khỏi danh sách theo dõi",
      });
    }
    return next;
  }

  function renewAccount(id, opts) {
    const list = loadAccounts();
    const idx = list.findIndex((a) => a.id === id);
    if (idx === -1) return null;

    const acc = list[idx];
    const addDays = Math.max(1, Number(opts.days) || 30);
    const now = Date.now();
    const baseMs =
      opts.mode === "from_now" || acc.expiresAt <= now ? now : acc.expiresAt;
    const nextExpires = baseMs + addDays * DAY_MS;

    const updated = {
      ...acc,
      expiresAt: nextExpires,
      totalDays: Math.max(addDays, Math.ceil((nextExpires - now) / DAY_MS)),
      orderCode: opts.orderCode ? String(opts.orderCode).trim() : acc.orderCode,
      note: opts.note ? String(opts.note).trim() : acc.note,
      isDemo: false,
    };
    list[idx] = updated;
    saveAccounts(list);

    pushHistory({
      action: `Gia hạn +${addDays} ngày`,
      email: updated.email,
      detail: opts.note || (opts.orderCode ? `Đơn ${opts.orderCode}` : "Gia hạn thành công"),
    });
    return updated;
  }

  function bulkAddAccounts(items) {
    const list = loadAccounts();
    const now = Date.now();
    const added = items.map((item, idx) => ({
      id: uid() + idx,
      email: item.email,
      expiresAt: now + item.days * DAY_MS,
      totalDays: Math.max(1, item.days),
      orderCode: item.orderCode || "",
      note: item.note || "",
      createdAt: now + idx,
      isDemo: false,
    }));

    saveAccounts(list.concat(added));
    if (added.length > 0) {
      pushHistory({
        action: "Nhập hàng loạt",
        email: `${added.length} tài khoản Gmail`,
        detail: `Từ ${added[0].email}${added.length > 1 ? "..." : ""}`,
      });
    }
    return added;
  }

  function clearDemoAccounts() {
    const list = loadAccounts().filter((a) => !a.isDemo);
    saveAccounts(list);
    localStorage.setItem(DEMO_FLAG_KEY, "0");
    return list;
  }

  function hasDemoAccounts() {
    return loadAccounts().some((a) => a.isDemo);
  }

  function exportJsonPayload() {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        accounts: loadAccounts(),
        history: loadHistory(),
      },
      null,
      2
    );
  }

  function importJsonPayload(rawText) {
    const parsed = JSON.parse(rawText);
    const rawAccounts = Array.isArray(parsed) ? parsed : parsed.accounts;
    if (!Array.isArray(rawAccounts)) {
      throw new Error("File JSON không chứa mảng accounts hợp lệ.");
    }

    const sanitized = rawAccounts
      .filter((a) => a && typeof a.email === "string" && a.email.trim())
      .map((a, idx) => ({
        id: a.id || uid() + idx,
        email: a.email.trim(),
        expiresAt: Number(a.expiresAt) || Date.now() + 30 * DAY_MS,
        totalDays: Math.max(1, Number(a.totalDays) || 30),
        orderCode: String(a.orderCode || "").trim(),
        note: String(a.note || "").trim(),
        createdAt: Number(a.createdAt) || Date.now(),
        isDemo: Boolean(a.isDemo),
      }));

    saveAccounts(sanitized);
    if (Array.isArray(parsed.history)) {
      saveHistory(parsed.history);
    }
    pushHistory({
      action: "Khôi phục JSON",
      email: `${sanitized.length} tài khoản`,
      detail: "Nạp dữ liệu từ file sao lưu",
    });
    return sanitized;
  }

  global.GmailStore = {
    DAY_MS,
    loadAccounts,
    saveAccounts,
    loadHistory,
    clearHistory,
    computeStatus,
    addAccount,
    updateAccount,
    deleteAccount,
    renewAccount,
    bulkAddAccounts,
    clearDemoAccounts,
    hasDemoAccounts,
    exportJsonPayload,
    importJsonPayload,
  };
})(window);
