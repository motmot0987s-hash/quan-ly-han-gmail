/**
 * Shared Data Store & Admin Auth for Gmail Expiry Tracker
 * Supports Customer lookup/request portal (index.html) and Admin management (admin.html).
 */
(function (global) {
  "use strict";

  const ACCOUNTS_KEY = "gmail_expiry_tracker_accounts_v1";
  const CUSTOMERS_KEY = "gmail_expiry_tracker_customers_v2";
  const REQUESTS_KEY = "gmail_expiry_tracker_requests_v2";
  const HISTORY_KEY = "gmail_expiry_tracker_history_v1";
  const SCHEMA_KEY = "gmail_expiry_tracker_schema_v2";
  const ADMIN_SESSION_KEY = "gmail_expiry_tracker_admin_session_v2";

  const DAY_MS = 24 * 60 * 60 * 1000;

  // Credentials: quantri_gmail / Gmail@2026!
  const ADMIN_USERNAME = "quantri_gmail";
  const ADMIN_PASS_HASH = "7c4fa27d3ef04297b8bdc35fc3d935ac8910b6dfd0a41f56e20f00630e82e830";

  function uid(prefix) {
    return (prefix || "id") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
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

  function createSeedCustomers() {
    const now = Date.now();
    return [
      {
        id: "cust_thao",
        name: "Chị Thảo",
        contact: "0901 234 567",
        channel: "Zalo",
        note: "Khách VIP - Dùng ChatGPT Plus gia hạn ngày 02 hàng tháng",
        createdAt: now - 30 * DAY_MS,
        isDemo: true,
      },
      {
        id: "cust_hoang",
        name: "Team Hoang",
        contact: "@teamhoang (ID: 8013015067)",
        channel: "Telegram",
        note: "Đối tác sỉ - Quản lý nhiều Gmail thiết kế & AI",
        createdAt: now - 28 * DAY_MS,
        isDemo: true,
      },
      {
        id: "cust_huy",
        name: "Anh Huy",
        contact: "0988 456 789",
        channel: "Zalo",
        note: "Khách lẻ - Gia hạn định kỳ 30 ngày",
        createdAt: now - 26 * DAY_MS,
        isDemo: true,
      },
      {
        id: "cust_media",
        name: "Team Media",
        contact: "media.agency@gmail.com",
        channel: "Email / Zalo",
        note: "Nhóm truyền thông - Đã cọc kỳ tiếp theo",
        createdAt: now - 20 * DAY_MS,
        isDemo: true,
      },
    ];
  }

  function createSeedAccounts() {
    const now = Date.now();
    const hour = 60 * 60 * 1000;
    const min = 60 * 1000;

    return [
      {
        id: "demo_1",
        email: "songthao7188@gmail.com",
        customerId: "cust_thao",
        customerName: "Chị Thảo",
        expiresAt: now + 1 * hour + 7 * min + 56 * 1000,
        totalDays: 30,
        orderCode: "#1055192",
        note: "ChatGPT Plus - Nhắc gia hạn trước 15h",
        internalNote: "Đã gửi tin nhắn nhắc Zalo lúc sáng",
        createdAt: now - 29 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_2",
        email: "minhhuyne024@gmail.com",
        customerId: "cust_huy",
        customerName: "Anh Huy",
        expiresAt: now + 1 * DAY_MS + 3 * hour + 36 * min,
        totalDays: 30,
        orderCode: "#1056337",
        note: "Gói tháng 30 ngày",
        internalNote: "",
        createdAt: now - 28 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_3",
        email: "huyvnhp84@gmail.com",
        customerId: "cust_huy",
        customerName: "Anh Huy",
        expiresAt: now + 2 * DAY_MS + 3 * hour + 26 * min,
        totalDays: 30,
        orderCode: "#1057323",
        note: "Canva Pro / Drive 2TB - Gia hạn tự động",
        internalNote: "Gói combo giảm 10%",
        createdAt: now - 27 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_4",
        email: "amberjessica.atx@gmail.com",
        customerId: "cust_hoang",
        customerName: "Team Hoang",
        expiresAt: now + 2 * DAY_MS + 6 * hour + 35 * min,
        totalDays: 30,
        orderCode: "#1057486",
        note: "Team Design - Cần xác nhận trước khi hết hạn",
        internalNote: "",
        createdAt: now - 26 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_5",
        email: "laicham.kt@gmail.com",
        customerId: "cust_hoang",
        customerName: "Team Hoang",
        expiresAt: now + 2 * DAY_MS + 20 * hour + 34 * min,
        totalDays: 30,
        orderCode: "#1057901",
        note: "Kế toán công ty - Gói tháng",
        internalNote: "",
        createdAt: now - 25 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_6",
        email: "thaoho.pr@gmail.com",
        customerId: "cust_media",
        customerName: "Team Media",
        expiresAt: now + 3 * DAY_MS + 3 * hour + 10 * min,
        totalDays: 30,
        orderCode: "#1058112",
        note: "Đã thanh toán cọc kỳ sau",
        internalNote: "Gia hạn ngay khi đến hạn",
        createdAt: now - 24 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_7",
        email: "nguyenminh.dev99@gmail.com",
        customerId: "cust_hoang",
        customerName: "Team Hoang",
        expiresAt: now + 14 * DAY_MS + 8 * hour + 20 * min,
        totalDays: 30,
        orderCode: "#1059210",
        note: "Gói Cursor Pro / Copilot",
        internalNote: "",
        createdAt: now - 16 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_8",
        email: "quangminh.studio@gmail.com",
        customerId: "cust_media",
        customerName: "Team Media",
        expiresAt: now + 26 * DAY_MS + 11 * hour + 45 * min,
        totalDays: 30,
        orderCode: "#1060045",
        note: "Khách Studio - Gia hạn ngày 28 vừa rồi",
        internalNote: "",
        createdAt: now - 4 * DAY_MS,
        isDemo: true,
      },
    ];
  }

  function createSeedRequests() {
    const now = Date.now();
    return [
      {
        id: "req_demo_1",
        accountId: "demo_1",
        email: "songthao7188@gmail.com",
        customerName: "Chị Thảo",
        requestedDays: 30,
        contactInfo: "Zalo 0901 234 567",
        note: "Nhờ shop gia hạn thêm 1 tháng, mình vừa chuyển khoản nhé.",
        status: "pending",
        createdAt: now - 25 * 60 * 1000,
        isDemo: true,
      },
    ];
  }

  function ensureInitialized() {
    const schemaVer = localStorage.getItem(SCHEMA_KEY);
    if (localStorage.getItem(ACCOUNTS_KEY) === null) {
      saveAccounts(createSeedAccounts());
    }
    if (localStorage.getItem(CUSTOMERS_KEY) === null) {
      saveCustomers(createSeedCustomers());
    }
    if (localStorage.getItem(REQUESTS_KEY) === null) {
      saveRequests(createSeedRequests());
    }
    if (schemaVer !== "2") {
      // Upgrade existing v1 accounts smoothly to include customerName
      const accounts = safeParse(localStorage.getItem(ACCOUNTS_KEY), []);
      const defaultCustMap = {
        demo_1: { customerId: "cust_thao", customerName: "Chị Thảo" },
        demo_2: { customerId: "cust_huy", customerName: "Anh Huy" },
        demo_3: { customerId: "cust_huy", customerName: "Anh Huy" },
        demo_4: { customerId: "cust_hoang", customerName: "Team Hoang" },
        demo_5: { customerId: "cust_hoang", customerName: "Team Hoang" },
        demo_6: { customerId: "cust_media", customerName: "Team Media" },
        demo_7: { customerId: "cust_hoang", customerName: "Team Hoang" },
        demo_8: { customerId: "cust_media", customerName: "Team Media" },
      };
      const migrated = accounts.map((a) => {
        if (a.customerName) return a;
        const matched = defaultCustMap[a.id];
        return {
          ...a,
          customerId: matched ? matched.customerId : "",
          customerName: matched ? matched.customerName : "Khách lẻ",
          internalNote: a.internalNote || "",
        };
      });
      saveAccounts(migrated);
      localStorage.setItem(SCHEMA_KEY, "2");
    }
  }

  function loadAccounts() {
    ensureInitialized();
    return safeParse(localStorage.getItem(ACCOUNTS_KEY), []);
  }

  function saveAccounts(list) {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  }

  function loadCustomers() {
    ensureInitialized();
    return safeParse(localStorage.getItem(CUSTOMERS_KEY), []);
  }

  function saveCustomers(list) {
    localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(list));
  }

  function loadRequests() {
    ensureInitialized();
    return safeParse(localStorage.getItem(REQUESTS_KEY), []);
  }

  function saveRequests(list) {
    localStorage.setItem(REQUESTS_KEY, JSON.stringify(list));
  }

  function loadHistory() {
    return safeParse(localStorage.getItem(HISTORY_KEY), []);
  }

  function saveHistory(list) {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 250)));
  }

  function pushHistory(entry) {
    const list = loadHistory();
    list.unshift({
      id: uid("hist"),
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

  function resolveCustomerName(customerId, fallbackName) {
    if (fallbackName && fallbackName.trim()) return fallbackName.trim();
    if (!customerId) return "Khách lẻ";
    const found = loadCustomers().find((c) => c.id === customerId);
    return found ? found.name : "Khách lẻ";
  }

  function ensureCustomerExistsByName(name) {
    const clean = String(name || "").trim();
    if (!clean) return { customerId: "", customerName: "Khách lẻ" };
    const customers = loadCustomers();
    const existing = customers.find((c) => c.name.toLowerCase() === clean.toLowerCase());
    if (existing) {
      return { customerId: existing.id, customerName: existing.name };
    }
    const created = addCustomer({ name: clean, contact: "", channel: "Zalo", note: "" });
    return { customerId: created.id, customerName: created.name };
  }

  // Account CRUD
  function addAccount(payload) {
    const list = loadAccounts();
    const cust = payload.customerId
      ? {
          customerId: payload.customerId,
          customerName: resolveCustomerName(payload.customerId, payload.customerName),
        }
      : ensureCustomerExistsByName(payload.customerName);

    const item = {
      id: uid("acc"),
      email: String(payload.email || "").trim(),
      customerId: cust.customerId,
      customerName: cust.customerName,
      expiresAt: Number(payload.expiresAt),
      totalDays: Math.max(1, Number(payload.totalDays) || 30),
      orderCode: String(payload.orderCode || "").trim(),
      note: String(payload.note || "").trim(),
      internalNote: String(payload.internalNote || "").trim(),
      createdAt: Date.now(),
      isDemo: false,
    };
    list.push(item);
    saveAccounts(list);
    pushHistory({
      action: "Thêm Gmail",
      email: item.email,
      detail: `${item.customerName} · ${item.totalDays} ngày${item.orderCode ? " (" + item.orderCode + ")" : ""}`,
    });
    return item;
  }

  function updateAccount(id, payload) {
    const list = loadAccounts();
    const idx = list.findIndex((a) => a.id === id);
    if (idx === -1) return null;

    const current = list[idx];
    let customerId = current.customerId || "";
    let customerName = current.customerName || "Khách lẻ";
    if (payload.customerId !== undefined || payload.customerName !== undefined) {
      if (payload.customerId) {
        customerId = payload.customerId;
        customerName = resolveCustomerName(payload.customerId, payload.customerName);
      } else if (payload.customerName !== undefined) {
        const res = ensureCustomerExistsByName(payload.customerName);
        customerId = res.customerId;
        customerName = res.customerName;
      }
    }

    const updated = {
      ...current,
      email: String(payload.email || current.email).trim(),
      customerId,
      customerName,
      expiresAt: Number(payload.expiresAt || current.expiresAt),
      totalDays: Math.max(1, Number(payload.totalDays) || current.totalDays || 30),
      orderCode: String(payload.orderCode !== undefined ? payload.orderCode : current.orderCode).trim(),
      note: String(payload.note !== undefined ? payload.note : current.note).trim(),
      internalNote: String(
        payload.internalNote !== undefined ? payload.internalNote : current.internalNote || ""
      ).trim(),
      isDemo: false,
    };
    list[idx] = updated;
    saveAccounts(list);
    pushHistory({
      action: "Cập nhật Gmail",
      email: updated.email,
      detail: `${updated.customerName} · ${updated.note || "Đã sửa thông tin"}`,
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
        action: "Xóa Gmail",
        email: target.email,
        detail: `Khách: ${target.customerName || "Khách lẻ"}`,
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
    const baseMs = opts.mode === "from_now" || acc.expiresAt <= now ? now : acc.expiresAt;
    const nextExpires = baseMs + addDays * DAY_MS;

    const updated = {
      ...acc,
      expiresAt: nextExpires,
      totalDays: Math.max(addDays, Math.ceil((nextExpires - now) / DAY_MS)),
      orderCode: opts.orderCode ? String(opts.orderCode).trim() : acc.orderCode,
      note: opts.note !== undefined && opts.note !== "" ? String(opts.note).trim() : acc.note,
      isDemo: false,
    };
    list[idx] = updated;
    saveAccounts(list);

    pushHistory({
      action: `Gia hạn +${addDays} ngày`,
      email: updated.email,
      detail: `${updated.customerName || "Khách lẻ"} · ${opts.note || opts.orderCode || "Gia hạn thành công"}`,
    });
    return updated;
  }

  function bulkAddAccounts(items) {
    const list = loadAccounts();
    const now = Date.now();
    const added = items.map((item, idx) => {
      const cust = ensureCustomerExistsByName(item.customerName || "Khách lẻ");
      return {
        id: uid("acc") + idx,
        email: item.email,
        customerId: cust.customerId,
        customerName: cust.customerName,
        expiresAt: now + item.days * DAY_MS,
        totalDays: Math.max(1, item.days),
        orderCode: item.orderCode || "",
        note: item.note || "",
        internalNote: "",
        createdAt: now + idx,
        isDemo: false,
      };
    });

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

  // Customer CRUD
  function addCustomer(payload) {
    const list = loadCustomers();
    const item = {
      id: uid("cust"),
      name: String(payload.name || "").trim(),
      contact: String(payload.contact || "").trim(),
      channel: String(payload.channel || "Zalo").trim(),
      note: String(payload.note || "").trim(),
      createdAt: Date.now(),
      isDemo: false,
    };
    list.push(item);
    saveCustomers(list);
    pushHistory({
      action: "Thêm khách hàng",
      email: item.name,
      detail: `${item.channel}${item.contact ? " · " + item.contact : ""}`,
    });
    return item;
  }

  function updateCustomer(id, payload) {
    const list = loadCustomers();
    const idx = list.findIndex((c) => c.id === id);
    if (idx === -1) return null;

    const current = list[idx];
    const nextName = String(payload.name || current.name).trim();
    const updated = {
      ...current,
      name: nextName,
      contact: String(payload.contact !== undefined ? payload.contact : current.contact).trim(),
      channel: String(payload.channel !== undefined ? payload.channel : current.channel).trim(),
      note: String(payload.note !== undefined ? payload.note : current.note).trim(),
      isDemo: false,
    };
    list[idx] = updated;
    saveCustomers(list);

    // Sync customerName on linked accounts
    const accounts = loadAccounts().map((a) =>
      a.customerId === id ? { ...a, customerName: nextName } : a
    );
    saveAccounts(accounts);

    pushHistory({
      action: "Cập nhật khách",
      email: updated.name,
      detail: updated.contact || "Đã lưu thông tin liên hệ",
    });
    return updated;
  }

  function deleteCustomer(id) {
    const list = loadCustomers();
    const target = list.find((c) => c.id === id);
    saveCustomers(list.filter((c) => c.id !== id));

    const accounts = loadAccounts().map((a) =>
      a.customerId === id ? { ...a, customerId: "", customerName: "Khách lẻ" } : a
    );
    saveAccounts(accounts);

    if (target) {
      pushHistory({
        action: "Xóa khách hàng",
        email: target.name,
        detail: "Các Gmail liên kết chuyển về Khách lẻ",
      });
    }
  }

  // Renewal Requests (from Customer Portal -> Admin Approval)
  function submitRenewalRequest(payload) {
    const list = loadRequests();
    const acc = loadAccounts().find((a) => a.id === payload.accountId);
    const req = {
      id: uid("req"),
      accountId: payload.accountId,
      email: acc ? acc.email : String(payload.email || "").trim(),
      customerName: acc ? acc.customerName : String(payload.customerName || "Khách hàng").trim(),
      requestedDays: Math.max(1, Number(payload.requestedDays) || 30),
      contactInfo: String(payload.contactInfo || "").trim(),
      note: String(payload.note || "").trim(),
      status: "pending",
      createdAt: Date.now(),
      isDemo: false,
    };
    list.unshift(req);
    saveRequests(list);
    pushHistory({
      action: "Khách gửi yêu cầu",
      email: req.email,
      detail: `Xin gia hạn +${req.requestedDays} ngày (${req.contactInfo || "Chờ duyệt"})`,
    });
    return req;
  }

  function approveRenewalRequest(reqId) {
    const list = loadRequests();
    const idx = list.findIndex((r) => r.id === reqId);
    if (idx === -1) return null;

    const req = list[idx];
    const updatedAcc = renewAccount(req.accountId, {
      days: req.requestedDays,
      mode: "extend",
      note: req.note || `Duyệt yêu cầu của ${req.customerName}`,
    });

    list[idx] = {
      ...req,
      status: "approved",
      resolvedAt: Date.now(),
      isDemo: false,
    };
    saveRequests(list);
    return { request: list[idx], account: updatedAcc };
  }

  function rejectRenewalRequest(reqId) {
    const list = loadRequests();
    const idx = list.findIndex((r) => r.id === reqId);
    if (idx === -1) return null;
    list[idx] = {
      ...list[idx],
      status: "rejected",
      resolvedAt: Date.now(),
      isDemo: false,
    };
    saveRequests(list);
    pushHistory({
      action: "Từ chối yêu cầu",
      email: list[idx].email,
      detail: "Admin đã đóng yêu cầu gia hạn",
    });
    return list[idx];
  }

  function clearDemoData() {
    saveAccounts(loadAccounts().filter((a) => !a.isDemo));
    saveCustomers(loadCustomers().filter((c) => !c.isDemo));
    saveRequests(loadRequests().filter((r) => !r.isDemo));
  }

  function hasDemoData() {
    return (
      loadAccounts().some((a) => a.isDemo) ||
      loadCustomers().some((c) => c.isDemo) ||
      loadRequests().some((r) => r.isDemo)
    );
  }

  // Backup Export / Import
  function exportJsonPayload() {
    return JSON.stringify(
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        accounts: loadAccounts(),
        customers: loadCustomers(),
        requests: loadRequests(),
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
      throw new Error("File JSON không chứa danh sách accounts hợp lệ.");
    }

    const sanitizedAccounts = rawAccounts
      .filter((a) => a && typeof a.email === "string" && a.email.trim())
      .map((a, idx) => ({
        id: a.id || uid("acc") + idx,
        email: a.email.trim(),
        customerId: a.customerId || "",
        customerName: String(a.customerName || "Khách lẻ").trim(),
        expiresAt: Number(a.expiresAt) || Date.now() + 30 * DAY_MS,
        totalDays: Math.max(1, Number(a.totalDays) || 30),
        orderCode: String(a.orderCode || "").trim(),
        note: String(a.note || "").trim(),
        internalNote: String(a.internalNote || "").trim(),
        createdAt: Number(a.createdAt) || Date.now(),
        isDemo: Boolean(a.isDemo),
      }));

    saveAccounts(sanitizedAccounts);
    if (Array.isArray(parsed.customers)) {
      saveCustomers(parsed.customers);
    }
    if (Array.isArray(parsed.requests)) {
      saveRequests(parsed.requests);
    }
    if (Array.isArray(parsed.history)) {
      saveHistory(parsed.history);
    }
    pushHistory({
      action: "Khôi phục JSON",
      email: `${sanitizedAccounts.length} tài khoản`,
      detail: "Đã nạp lại toàn bộ dữ liệu hệ thống",
    });
    return sanitizedAccounts;
  }

  // Admin Auth Helpers
  async function sha256Hex(text) {
    if (global.crypto && global.crypto.subtle) {
      const enc = new TextEncoder().encode(text);
      const buf = await global.crypto.subtle.digest("SHA-256", enc);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    return "";
  }

  async function loginAdmin(username, password) {
    const cleanUser = String(username || "").trim();
    if (cleanUser !== ADMIN_USERNAME) return false;
    const hash = await sha256Hex(String(password || ""));
    if (hash === ADMIN_PASS_HASH) {
      localStorage.setItem(
        ADMIN_SESSION_KEY,
        JSON.stringify({ user: cleanUser, loggedAt: Date.now() })
      );
      return true;
    }
    return false;
  }

  function isAdminLoggedIn() {
    try {
      const raw = localStorage.getItem(ADMIN_SESSION_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return parsed && parsed.user === ADMIN_USERNAME;
    } catch (_) {
      return false;
    }
  }

  function logoutAdmin() {
    localStorage.removeItem(ADMIN_SESSION_KEY);
  }

  global.GmailStore = {
    DAY_MS,
    ADMIN_USERNAME,
    loadAccounts,
    saveAccounts,
    loadCustomers,
    saveCustomers,
    loadRequests,
    saveRequests,
    loadHistory,
    clearHistory,
    computeStatus,
    addAccount,
    updateAccount,
    deleteAccount,
    renewAccount,
    bulkAddAccounts,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    submitRenewalRequest,
    approveRenewalRequest,
    rejectRenewalRequest,
    clearDemoData,
    hasDemoData,
    exportJsonPayload,
    importJsonPayload,
    loginAdmin,
    isAdminLoggedIn,
    logoutAdmin,
  };
})(window);
