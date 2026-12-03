/**
 * Shared Data Store & Role Authentication for Gmail Expiry Tracker
 * - Supports Customer Branches (login by branch username/pass OR exact Gmail lookup)
 * - Supports Full-privilege Admin Portal (configurable username & SHA-256 hashed password)
 */
(function (global) {
  "use strict";

  const ACCOUNTS_KEY = "gmail_expiry_tracker_accounts_v1";
  const CUSTOMERS_KEY = "gmail_expiry_tracker_customers_v2";
  const REQUESTS_KEY = "gmail_expiry_tracker_requests_v2";
  const HISTORY_KEY = "gmail_expiry_tracker_history_v1";
  const SCHEMA_KEY = "gmail_expiry_tracker_schema_v6";
  const ADMIN_CONFIG_KEY = "gmail_expiry_tracker_admin_cfg_v3";
  const ADMIN_SESSION_KEY = "gmail_expiry_tracker_admin_session_v3";
  const CUSTOMER_SESSION_KEY = "gmail_expiry_tracker_customer_session_v3";
  const CONTACT_CONFIG_KEY = "gmail_expiry_tracker_contact_v3";
  const PRICING_CONFIG_KEY = "gmail_expiry_tracker_pricing_v7";
  const SHEET_SYNC_CONFIG_KEY = "gmail_expiry_tracker_sheet_cfg_v1";

  const SERVICES = {
    gmail: { key: "gmail", label: "Gmail", badge: "GMAIL", accountLabel: "TÀI KHOẢN GMAIL" },
    zoom: { key: "zoom", label: "Zoom", badge: "ZOOM", accountLabel: "TÀI KHOẢN ZOOM" },
    office365: { key: "office365", label: "Office 365", badge: "OFFICE 365", accountLabel: "TÀI KHOẢN OFFICE 365" },
  };

  function normalizeServiceKey(raw) {
    const clean = String(raw || "").trim().toLowerCase().replace(/\s+/g, "");
    if (clean === "zoom") return "zoom";
    if (clean === "office365" || clean === "o365" || clean === "m365" || clean === "office") {
      return "office365";
    }
    return "gmail";
  }

  function getServiceMeta(serviceKey) {
    return SERVICES[normalizeServiceKey(serviceKey)];
  }

  const DAY_MS = 24 * 60 * 60 * 1000;

  // Default Admin credentials: admin / Admin@2026!
  const DEFAULT_ADMIN_USER = "admin";
  const DEFAULT_ADMIN_HASH = "f0ce0e86206541c60bc47be815f83eba98004f63c883e6d71ff5cc929cb5f9ca";

  function uid(prefix) {
    return (prefix || "id") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function safeParseArray(raw) {
    const res = safeParse(raw, []);
    return Array.isArray(res) ? res : [];
  }

  function slugifyUsername(name) {
    return String(name || "khach")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "d")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 20) || "khach" + Math.floor(Math.random() * 900 + 100);
  }

  function createSeedCustomers() {
    const now = Date.now();
    return [
      {
        id: "cust_nguyenvana",
        name: "Nguyễn Văn A",
        tier: "retail",
        username: "nguyenvana",
        password: "123456",
        contact: "0900 111 222",
        channel: "Zalo",
        note: "Khách lẻ mẫu - Gói gia hạn định kỳ hàng tháng",
        createdAt: now - 30 * DAY_MS,
        isDemo: true,
      },
      {
        id: "cust_ctvmau01",
        name: "CTV Mẫu 01",
        tier: "ctv",
        username: "ctvmau01",
        password: "123456",
        contact: "0900 333 444",
        channel: "Zalo",
        note: "Cộng tác viên mẫu - Áp dụng bảng giá đại lý",
        createdAt: now - 28 * DAY_MS,
        isDemo: true,
      },
      {
        id: "cust_tranthib",
        name: "Trần Thị B",
        tier: "retail",
        username: "tranthib",
        password: "123456",
        contact: "0900 555 666",
        channel: "Zalo",
        note: "Khách lẻ mẫu - Gia hạn gói 30 ngày",
        createdAt: now - 26 * DAY_MS,
        isDemo: true,
      },
      {
        id: "cust_ctvmau02",
        name: "CTV Mẫu 02",
        tier: "ctv",
        username: "ctvmau02",
        password: "123456",
        contact: "ctvmau02@gmail.com",
        channel: "Email / Zalo",
        note: "Cộng tác viên mẫu - Quản lý nhiều tài khoản",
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
        service: "gmail",
        email: "nguyenvana@gmail.com",
        customerId: "cust_nguyenvana",
        customerName: "Nguyễn Văn A",
        expiresAt: now + 1 * hour + 12 * min + 30 * 1000,
        totalDays: 30,
        orderCode: "#100101",
        note: "Gmail cá nhân - Sắp hết hạn trong ngày",
        internalNote: "Ghi chú nội bộ mẫu",
        createdAt: now - 29 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_2",
        service: "zoom",
        email: "zoom.nguyenvana@meeting.vn",
        customerId: "cust_nguyenvana",
        customerName: "Nguyễn Văn A",
        expiresAt: now + 2 * DAY_MS + 4 * hour + 20 * min,
        totalDays: 30,
        orderCode: "#ZM1001",
        note: "Zoom Pro 100 người - Gia hạn hàng tháng",
        internalNote: "",
        createdAt: now - 28 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_3",
        service: "office365",
        email: "office365@tranthib.vn",
        customerId: "cust_tranthib",
        customerName: "Trần Thị B",
        expiresAt: now + 3 * DAY_MS + 3 * hour + 15 * min,
        totalDays: 30,
        orderCode: "#O36501",
        note: "Office 365 Family + 1TB OneDrive",
        internalNote: "",
        createdAt: now - 27 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_4",
        service: "gmail",
        email: "tranthib.01@gmail.com",
        customerId: "cust_tranthib",
        customerName: "Trần Thị B",
        expiresAt: now + 1 * DAY_MS + 6 * hour + 40 * min,
        totalDays: 30,
        orderCode: "#100102",
        note: "Gói Gmail 30 ngày",
        internalNote: "",
        createdAt: now - 26 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_5",
        service: "zoom",
        email: "zoom.ctv01@meeting.vn",
        customerId: "cust_ctvmau01",
        customerName: "CTV Mẫu 01",
        expiresAt: now + 2 * DAY_MS + 20 * hour + 10 * min,
        totalDays: 30,
        orderCode: "#ZM2001",
        note: "Zoom Pro CTV - Phòng họp không giới hạn",
        internalNote: "",
        createdAt: now - 25 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_6",
        service: "office365",
        email: "m365.ctv01@outlook.com",
        customerId: "cust_ctvmau01",
        customerName: "CTV Mẫu 01",
        expiresAt: now + 8 * DAY_MS + 3 * hour + 10 * min,
        totalDays: 30,
        orderCode: "#O36502",
        note: "Office 365 CTV - 5 thiết bị",
        internalNote: "",
        createdAt: now - 22 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_7",
        service: "gmail",
        email: "ctv01.khach1@gmail.com",
        customerId: "cust_ctvmau01",
        customerName: "CTV Mẫu 01",
        expiresAt: now + 14 * DAY_MS + 8 * hour + 20 * min,
        totalDays: 30,
        orderCode: "#100107",
        note: "Gói Gmail dài hạn CTV",
        internalNote: "",
        createdAt: now - 16 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_8",
        service: "zoom",
        email: "zoom.ctv02@meeting.vn",
        customerId: "cust_ctvmau02",
        customerName: "CTV Mẫu 02",
        expiresAt: now + 19 * DAY_MS + 11 * hour + 45 * min,
        totalDays: 30,
        orderCode: "#ZM2002",
        note: "Zoom Pro CTV - Nhánh 02",
        internalNote: "",
        createdAt: now - 11 * DAY_MS,
        isDemo: true,
      },
      {
        id: "demo_9",
        service: "office365",
        email: "m365.ctv02@outlook.com",
        customerId: "cust_ctvmau02",
        customerName: "CTV Mẫu 02",
        expiresAt: now + 26 * DAY_MS + 5 * hour + 30 * min,
        totalDays: 30,
        orderCode: "#O36503",
        note: "Office 365 CTV - Kích hoạt mới",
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
        service: "gmail",
        email: "nguyenvana@gmail.com",
        customerName: "Nguyễn Văn A",
        tier: "retail",
        requestedDays: 30,
        estimatedPrice: 100000,
        contactInfo: "Zalo 0900 111 222",
        note: "Yêu cầu gia hạn mẫu Gmail 30 ngày.",
        status: "pending",
        createdAt: now - 25 * 60 * 1000,
        isDemo: true,
      },
      {
        id: "req_demo_2",
        accountId: "demo_5",
        service: "zoom",
        email: "zoom.ctv01@meeting.vn",
        customerName: "CTV Mẫu 01",
        tier: "ctv",
        requestedDays: 30,
        estimatedPrice: 120000,
        contactInfo: "Zalo 0900 333 444",
        note: "CTV xin gia hạn thêm 1 tháng Zoom Pro.",
        status: "pending",
        createdAt: now - 10 * 60 * 1000,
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
    if (localStorage.getItem(ADMIN_CONFIG_KEY) === null) {
      localStorage.setItem(
        ADMIN_CONFIG_KEY,
        JSON.stringify({
          username: DEFAULT_ADMIN_USER,
          passHash: DEFAULT_ADMIN_HASH,
          isDefault: true,
        })
      );
    }

    if (schemaVer !== "6") {
      // Sync demo seeds across Gmail, Zoom, Office 365 while keeping user-created items
      const oldDemoCustIds = new Set(["cust_thao", "cust_hoang", "cust_huy", "cust_media"]);
      const customCustomers = safeParseArray(localStorage.getItem(CUSTOMERS_KEY)).filter(
        (c) => !c.isDemo && !oldDemoCustIds.has(c.id)
      );
      const customAccounts = safeParseArray(localStorage.getItem(ACCOUNTS_KEY))
        .filter((a) => !a.isDemo && !String(a.id || "").startsWith("demo_"))
        .map((a) => ({ ...a, service: normalizeServiceKey(a.service) }));
      const customRequests = safeParseArray(localStorage.getItem(REQUESTS_KEY))
        .filter((r) => !r.isDemo && !String(r.id || "").startsWith("req_demo_"))
        .map((r) => ({ ...r, service: normalizeServiceKey(r.service) }));

      saveCustomers(customCustomers.concat(createSeedCustomers()));
      saveAccounts(customAccounts.concat(createSeedAccounts()));
      saveRequests(customRequests.concat(createSeedRequests()));

      localStorage.setItem(SCHEMA_KEY, "6");
    }
  }

  function loadAccounts() {
    ensureInitialized();
    return safeParseArray(localStorage.getItem(ACCOUNTS_KEY));
  }

  function saveAccounts(list) {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  }

  function loadCustomers() {
    ensureInitialized();
    return safeParseArray(localStorage.getItem(CUSTOMERS_KEY));
  }

  function saveCustomers(list) {
    localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(list));
  }

  function loadRequests() {
    ensureInitialized();
    return safeParseArray(localStorage.getItem(REQUESTS_KEY));
  }

  function saveRequests(list) {
    localStorage.setItem(REQUESTS_KEY, JSON.stringify(list));
  }

  function loadHistory() {
    return safeParseArray(localStorage.getItem(HISTORY_KEY));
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
    const created = addCustomer({
      name: clean,
      username: slugifyUsername(clean),
      password: "123456",
      contact: "",
      channel: "Zalo",
      note: "",
    });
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
      service: normalizeServiceKey(payload.service),
      email: String(payload.email || "").trim(),
      accountPassword: String(payload.accountPassword || "").trim(),
      customerId: cust.customerId,
      customerName: cust.customerName,
      expiresAt: Number(payload.expiresAt),
      totalDays: Math.max(1, Number(payload.totalDays) || 30),
      orderCode: String(payload.orderCode || "").trim(),
      customPrice: Number(payload.customPrice) > 0 ? Math.round(Number(payload.customPrice)) : 0,
      note: String(payload.note || "").trim(),
      internalNote: String(payload.internalNote || "").trim(),
      createdAt: Date.now(),
      isDemo: false,
    };
    list.push(item);
    saveAccounts(list);
    pushHistory({
      action: `Thêm ${getServiceMeta(item.service).label}`,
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
      service: payload.service !== undefined ? normalizeServiceKey(payload.service) : normalizeServiceKey(current.service),
      email: String(payload.email || current.email).trim(),
      accountPassword: String(
        payload.accountPassword !== undefined ? payload.accountPassword : current.accountPassword || ""
      ).trim(),
      customerId,
      customerName,
      expiresAt: Number(payload.expiresAt || current.expiresAt),
      totalDays: Math.max(1, Number(payload.totalDays) || current.totalDays || 30),
      orderCode: String(payload.orderCode !== undefined ? payload.orderCode : current.orderCode).trim(),
      customPrice:
        payload.customPrice !== undefined
          ? (Number(payload.customPrice) > 0 ? Math.round(Number(payload.customPrice)) : 0)
          : (Number(current.customPrice) || 0),
      note: String(payload.note !== undefined ? payload.note : current.note).trim(),
      internalNote: String(
        payload.internalNote !== undefined ? payload.internalNote : current.internalNote || ""
      ).trim(),
      isDemo: false,
    };
    list[idx] = updated;
    saveAccounts(list);
    pushHistory({
      action: `Cập nhật ${getServiceMeta(updated.service).label}`,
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
        service: normalizeServiceKey(item.service),
        email: item.email,
        accountPassword: String(item.accountPassword || "").trim(),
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
        email: `${added.length} tài khoản`,
        detail: `Từ ${added[0].email}${added.length > 1 ? "..." : ""}`,
      });
    }
    return added;
  }

  // Customer Branch CRUD
  function addCustomer(payload) {
    const list = loadCustomers();
    const item = {
      id: uid("cust"),
      name: String(payload.name || "").trim(),
      tier: payload.tier === "ctv" ? "ctv" : "retail",
      username: String(payload.username || slugifyUsername(payload.name)).trim().toLowerCase(),
      password: String(payload.password || "123456").trim(),
      contact: String(payload.contact || "").trim(),
      channel: String(payload.channel || "Zalo").trim(),
      note: String(payload.note || "").trim(),
      createdAt: Date.now(),
      isDemo: false,
    };
    list.push(item);
    saveCustomers(list);
    pushHistory({
      action: "Thêm nhánh khách",
      email: item.name,
      detail: `${item.tier === "ctv" ? "CTV" : "Khách lẻ"} · TK: ${item.username}`,
    });
    return item;
  }

  function updateCustomer(id, payload) {
    const list = loadCustomers();
    const idx = list.findIndex((c) => c.id === id);
    if (idx === -1) return null;

    const current = list[idx];
    const nextName = String(payload.name || current.name).trim();
    const nextTier = payload.tier !== undefined ? (payload.tier === "ctv" ? "ctv" : "retail") : (current.tier || "retail");
    const updated = {
      ...current,
      name: nextName,
      tier: nextTier,
      username: String(payload.username !== undefined ? payload.username : current.username)
        .trim()
        .toLowerCase(),
      password: String(payload.password !== undefined ? payload.password : current.password).trim(),
      contact: String(payload.contact !== undefined ? payload.contact : current.contact).trim(),
      channel: String(payload.channel !== undefined ? payload.channel : current.channel).trim(),
      note: String(payload.note !== undefined ? payload.note : current.note).trim(),
      isDemo: false,
    };
    list[idx] = updated;
    saveCustomers(list);

    const accounts = loadAccounts().map((a) =>
      a.customerId === id ? { ...a, customerName: nextName } : a
    );
    saveAccounts(accounts);

    pushHistory({
      action: "Cập nhật nhánh khách",
      email: updated.name,
      detail: `${nextTier === "ctv" ? "CTV" : "Khách lẻ"} · TK: ${updated.username}`,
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
        action: "Xóa nhánh khách",
        email: target.name,
        detail: "Các Gmail liên kết chuyển về Khách lẻ",
      });
    }
  }

  // Customer Portal Auth & Scoped Check
  function loginCustomerBranch(identifier, password) {
    const cleanId = String(identifier || "").trim().toLowerCase();
    const cleanPass = String(password || "").trim();
    if (!cleanId || !cleanPass) return null;

    const customers = loadCustomers();
    let matched = customers.find(
      (c) => (c.username || "").toLowerCase() === cleanId && c.password === cleanPass
    );

    // Also allow logging in using any owned Gmail + branch password
    if (!matched) {
      const acc = loadAccounts().find((a) => a.email.toLowerCase() === cleanId);
      if (acc && acc.customerId) {
        const owner = customers.find((c) => c.id === acc.customerId && c.password === cleanPass);
        if (owner) matched = owner;
      }
    }

    if (!matched) return null;

    const session = {
      mode: "branch",
      customerId: matched.id,
      customerName: matched.name,
      tier: matched.tier === "ctv" ? "ctv" : "retail",
      username: matched.username,
      loggedAt: Date.now(),
    };
    localStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function startExactEmailSession(email) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail) return null;

    const matches = loadAccounts().filter((a) => a.email.toLowerCase() === cleanEmail);
    if (matches.length === 0) return { found: false, email: cleanEmail };

    const tier = getAccountTier(matches[0]);
    const session = {
      mode: "email",
      email: matches[0].email,
      customerName: matches[0].customerName || "Khách tra cứu",
      tier,
      loggedAt: Date.now(),
    };
    localStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify(session));
    return { found: true, session };
  }

  function getCustomerSession() {
    ensureInitialized();
    const raw = localStorage.getItem(CUSTOMER_SESSION_KEY);
    if (!raw) return null;
    const session = safeParse(raw, null);
    if (!session || !session.mode) return null;
    return session;
  }

  function logoutCustomer() {
    localStorage.removeItem(CUSTOMER_SESSION_KEY);
  }

  function getCustomerScopedAccounts(session) {
    if (!session) return [];
    const accounts = loadAccounts();
    if (session.mode === "email") {
      const target = String(session.email || "").toLowerCase();
      return accounts.filter((a) => a.email.toLowerCase() === target);
    }
    if (session.mode === "branch") {
      return accounts.filter(
        (a) =>
          a.customerId === session.customerId ||
          (a.customerName || "").toLowerCase() === (session.customerName || "").toLowerCase()
      );
    }
    return [];
  }

  // Renewal Requests
  function submitRenewalRequest(payload) {
    const list = loadRequests();
    const acc = loadAccounts().find((a) => a.id === payload.accountId);
    const service = acc ? normalizeServiceKey(acc.service) : normalizeServiceKey(payload.service);
    const tier = acc ? getAccountTier(acc) : "retail";
    const reqDays = Math.max(1, Number(payload.requestedDays) || 30);
    const estimatedPrice = acc
      ? computePriceForDays(tier, reqDays, acc.customPrice, service)
      : computePriceForDays(tier, reqDays, 0, service);

    const req = {
      id: uid("req"),
      accountId: payload.accountId,
      service,
      email: acc ? acc.email : String(payload.email || "").trim(),
      customerName: acc ? acc.customerName : String(payload.customerName || "Khách hàng").trim(),
      tier,
      requestedDays: reqDays,
      estimatedPrice,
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
      detail: `${getServiceMeta(service).label} · ${tier === "ctv" ? "CTV" : "Khách lẻ"} · +${req.requestedDays}n (${formatVnd(estimatedPrice)})`,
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
        version: 3,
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
        service: normalizeServiceKey(a.service),
        email: a.email.trim(),
        accountPassword: String(a.accountPassword || "").trim(),
        customerId: a.customerId || "",
        customerName: String(a.customerName || "Khách lẻ").trim(),
        expiresAt: Number(a.expiresAt) || Date.now() + 30 * DAY_MS,
        totalDays: Math.max(1, Number(a.totalDays) || 30),
        orderCode: String(a.orderCode || "").trim(),
        customPrice: Number(a.customPrice) > 0 ? Math.round(Number(a.customPrice)) : 0,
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

  function getSheetSyncConfig() {
    const parsed = safeParse(localStorage.getItem(SHEET_SYNC_CONFIG_KEY), null);
    return {
      sheetUrl:
        (parsed && parsed.sheetUrl) ||
        "https://docs.google.com/spreadsheets/d/16Wq3HNbdy6kC8etVB8ZASnwdyNN_OIylnVLSaUHZ1CE/edit",
      appsScriptUrl: (parsed && String(parsed.appsScriptUrl || "").trim()) || "",
      autoPushToSheet:
        parsed && parsed.autoPushToSheet !== undefined ? Boolean(parsed.autoPushToSheet) : true,
      lastSyncAt: (parsed && Number(parsed.lastSyncAt)) || 0,
      lastPushAt: (parsed && Number(parsed.lastPushAt)) || 0,
      stats: (parsed && parsed.stats) || null,
    };
  }

  function saveSheetSyncConfig(cfg) {
    const cur = getSheetSyncConfig();
    const next = {
      sheetUrl: cfg && cfg.sheetUrl !== undefined ? String(cfg.sheetUrl).trim() : cur.sheetUrl,
      appsScriptUrl:
        cfg && cfg.appsScriptUrl !== undefined ? String(cfg.appsScriptUrl).trim() : cur.appsScriptUrl,
      autoPushToSheet:
        cfg && cfg.autoPushToSheet !== undefined ? Boolean(cfg.autoPushToSheet) : cur.autoPushToSheet,
      lastSyncAt: cfg && cfg.lastSyncAt ? Number(cfg.lastSyncAt) : cur.lastSyncAt,
      lastPushAt: cfg && cfg.lastPushAt ? Number(cfg.lastPushAt) : cur.lastPushAt,
      stats: cfg && cfg.stats ? cfg.stats : cur.stats,
    };
    localStorage.setItem(SHEET_SYNC_CONFIG_KEY, JSON.stringify(next));
    return next;
  }

  function mergeSheetSyncData({ accounts, customers, stats, sheetUrl }) {
    ensureInitialized();
    const existingAll = loadAccounts();
    const hadPreviousSync = existingAll.some((a) => String(a.id || "").startsWith("gs_"));
    const prevGsByKey = new Map();
    existingAll
      .filter((a) => String(a.id || "").startsWith("gs_"))
      .forEach((a) => {
        prevGsByKey.set(`${normalizeServiceKey(a.service)}::${a.email.toLowerCase()}`, a);
      });

    const manualAccounts = existingAll.filter(
      (a) =>
        !a.isDemo &&
        !String(a.id || "").startsWith("demo_") &&
        !String(a.id || "").startsWith("gs_")
    );
    const manualCustomers = loadCustomers().filter(
      (c) => !c.isDemo && !String(c.id || "").startsWith("cust_gs_")
    );
    const manualRequests = loadRequests().filter(
      (r) => !r.isDemo && !String(r.id || "").startsWith("req_demo_")
    );

    const nowMs = Date.now();
    const syncedAccounts = (Array.isArray(accounts) ? accounts : []).map((a, idx) => {
      const svc = normalizeServiceKey(a.service);
      const key = `${svc}::${String(a.email || "").toLowerCase()}`;
      const prev = prevGsByKey.get(key);
      let createdAt = Number(a.createdAt) || nowMs;
      if (!a.hasBuyDate) {
        if (prev && prev.hasBuyDate !== undefined && prev.createdAt) {
          createdAt = prev.createdAt;
        } else if (hadPreviousSync && !prev) {
          createdAt = nowMs + idx;
        }
      }
      return {
        ...a,
        service: svc,
        createdAt,
        isDemo: false,
      };
    });
    const syncedCustomers = (Array.isArray(customers) ? customers : []).map((c) => ({
      ...c,
      tier: c.tier === "ctv" ? "ctv" : "retail",
      isDemo: false,
    }));

    saveAccounts([...manualAccounts, ...syncedAccounts]);
    saveCustomers([...manualCustomers, ...syncedCustomers]);
    saveRequests(manualRequests);
    localStorage.setItem(SCHEMA_KEY, "6");

    saveSheetSyncConfig({
      sheetUrl,
      lastSyncAt: Date.now(),
      stats,
    });

    pushHistory({
      action: "Đồng bộ Google Sheet",
      email: `${syncedAccounts.length} tài khoản`,
      detail: `Zoom ${stats ? stats.zoom : 0} · Office 365 ${stats ? (stats.o365Ctv || 0) + (stats.o365Fam || 0) + (stats.o365Slots || 0) : 0}`,
    });

    return {
      total: manualAccounts.length + syncedAccounts.length,
      syncedCount: syncedAccounts.length,
      manualCount: manualAccounts.length,
    };
  }

  // Admin Config & Auth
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

  function getAdminConfig() {
    ensureInitialized();
    const raw = localStorage.getItem(ADMIN_CONFIG_KEY);
    const cfg = safeParse(raw, null);
    if (cfg && cfg.username && cfg.passHash) return cfg;
    return {
      username: DEFAULT_ADMIN_USER,
      passHash: DEFAULT_ADMIN_HASH,
      isDefault: true,
    };
  }

  async function loginAdmin(username, password) {
    const cleanUser = String(username || "").trim();
    const cfg = getAdminConfig();
    if (cleanUser !== cfg.username) return false;
    const hash = await sha256Hex(String(password || ""));
    if (hash === cfg.passHash) {
      localStorage.setItem(
        ADMIN_SESSION_KEY,
        JSON.stringify({ user: cleanUser, loggedAt: Date.now() })
      );
      return true;
    }
    return false;
  }

  async function changeAdminCredentials(currentPassword, newUsername, newPassword) {
    const cfg = getAdminConfig();
    const curHash = await sha256Hex(String(currentPassword || ""));
    if (curHash !== cfg.passHash) {
      throw new Error("Mật khẩu hiện tại không đúng.");
    }
    const cleanUser = String(newUsername || "").trim();
    const cleanPass = String(newPassword || "");
    if (cleanUser.length < 3) {
      throw new Error("Tên đăng nhập Admin phải có ít nhất 3 ký tự.");
    }
    if (cleanPass.length < 6) {
      throw new Error("Mật khẩu mới phải có ít nhất 6 ký tự.");
    }

    const nextHash = await sha256Hex(cleanPass);
    localStorage.setItem(
      ADMIN_CONFIG_KEY,
      JSON.stringify({
        username: cleanUser,
        passHash: nextHash,
        isDefault: false,
        updatedAt: Date.now(),
      })
    );
    localStorage.setItem(
      ADMIN_SESSION_KEY,
      JSON.stringify({ user: cleanUser, loggedAt: Date.now() })
    );
    pushHistory({
      action: "Đổi TK Admin",
      email: cleanUser,
      detail: "Đã cập nhật tên đăng nhập và mật khẩu quản trị mới",
    });
    return cleanUser;
  }

  function isAdminLoggedIn() {
    try {
      const raw = localStorage.getItem(ADMIN_SESSION_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      const cfg = getAdminConfig();
      return parsed && parsed.user === cfg.username;
    } catch (_) {
      return false;
    }
  }

  function logoutAdmin() {
    localStorage.removeItem(ADMIN_SESSION_KEY);
  }

  // Zalo & Shop Contact Helpers
  function normalizeZaloUrl(rawInput) {
    const clean = String(rawInput || "").trim();
    if (!clean) return "";
    if (/^https?:\/\//i.test(clean)) return clean;
    if (/^zalo\.me\//i.test(clean)) return "https://" + clean;
    // Strip formatting characters to detect a Vietnamese phone number
    let digits = clean.replace(/[^0-9+]/g, "");
    if (digits.startsWith("+84")) digits = "0" + digits.slice(3);
    if (digits.startsWith("84") && digits.length >= 10) digits = "0" + digits.slice(2);
    if (/^0\d{8,10}$/.test(digits)) {
      return "https://zalo.me/" + digits;
    }
    return "";
  }

  function getContactConfig() {
    const raw = localStorage.getItem(CONTACT_CONFIG_KEY);
    const parsed = safeParse(raw, null);
    if (parsed && typeof parsed === "object" && parsed.zaloInput !== "https://zalo.me/g/jxlwik361") {
      const rawLabel = String(parsed.zaloLabel || "").trim();
      const cleanLabel =
        !rawLabel || rawLabel === "Nhắn Zalo: 0396891837" ? "Nhắn Zalo hỗ trợ" : rawLabel;
      return {
        zaloInput: String(parsed.zaloInput || ""),
        zaloUrl: normalizeZaloUrl(parsed.zaloInput || parsed.zaloUrl || ""),
        zaloLabel: cleanLabel,
        shopUrl: String(parsed.shopUrl || "").trim(),
      };
    }
    return {
      zaloInput: "0396891837",
      zaloUrl: "https://zalo.me/0396891837",
      zaloLabel: "Nhắn Zalo hỗ trợ",
      shopUrl: "",
    };
  }

  function saveContactConfig(payload) {
    const next = {
      zaloInput: String(payload.zaloInput || "").trim(),
      zaloUrl: normalizeZaloUrl(payload.zaloInput),
      zaloLabel: String(payload.zaloLabel || "Nhắn Zalo hỗ trợ").trim(),
      shopUrl: String(payload.shopUrl || "").trim(),
    };
    localStorage.setItem(CONTACT_CONFIG_KEY, JSON.stringify(next));
    pushHistory({
      action: "Cập nhật Zalo",
      email: next.zaloUrl || "Đã tắt link Zalo",
      detail: next.shopUrl || next.zaloLabel,
    });
    return next;
  }

  const PRICING_PERIODS = [7, 15, 30, 90, 180, 365];

  // CTV vs Retail Tier Pricing per Service Branch (gmail | zoom | office365)
  // - Zoom Pro (100 người, tối đa 30h, nâng chính chủ): Lẻ 60k/1T · 160k/3T · 320k/6T · 550k/1N | CTV 40k/1T nhân lên
  // - Office 365 (theo năm): Lẻ 149k/1N | CTV 90k/1N
  function getDefaultPricing() {
    return {
      gmail: {
        ctv: { 7: 25000, 15: 45000, 30: 80000, 90: 220000, 180: 420000, 365: 800000 },
        retail: { 7: 35000, 15: 60000, 30: 100000, 90: 280000, 180: 540000, 365: 1000000 },
      },
      zoom: {
        ctv: { 7: 15000, 15: 25000, 30: 40000, 90: 120000, 180: 240000, 365: 480000 },
        retail: { 7: 20000, 15: 35000, 30: 60000, 90: 160000, 180: 320000, 365: 550000 },
      },
      office365: {
        ctv: { 7: 3000, 15: 6000, 30: 10000, 90: 30000, 180: 50000, 365: 90000 },
        retail: { 7: 5000, 15: 10000, 30: 15000, 90: 45000, 180: 80000, 365: 149000 },
      },
    };
  }

  function getPricingConfig(serviceKey) {
    const defaults = getDefaultPricing();
    const parsed = safeParse(localStorage.getItem(PRICING_CONFIG_KEY), null);
    const merged = {
      gmail: {
        ctv: { ...defaults.gmail.ctv, ...((parsed && parsed.gmail && parsed.gmail.ctv) || {}) },
        retail: { ...defaults.gmail.retail, ...((parsed && parsed.gmail && parsed.gmail.retail) || {}) },
      },
      zoom: {
        ctv: { ...defaults.zoom.ctv, ...((parsed && parsed.zoom && parsed.zoom.ctv) || {}) },
        retail: { ...defaults.zoom.retail, ...((parsed && parsed.zoom && parsed.zoom.retail) || {}) },
      },
      office365: {
        ctv: { ...defaults.office365.ctv, ...((parsed && parsed.office365 && parsed.office365.ctv) || {}) },
        retail: { ...defaults.office365.retail, ...((parsed && parsed.office365 && parsed.office365.retail) || {}) },
      },
    };
    if (serviceKey) {
      return merged[normalizeServiceKey(serviceKey)];
    }
    return merged;
  }

  function savePricingConfig(serviceKey, payload) {
    const svc = normalizeServiceKey(serviceKey);
    const all = getPricingConfig();
    const defaults = getDefaultPricing()[svc];
    const cleanMap = (src, fb) => {
      const out = {};
      PRICING_PERIODS.forEach((d) => {
        const val = Number(src && src[d]);
        out[d] = Number.isFinite(val) && val >= 0 ? Math.round(val) : fb[d];
      });
      return out;
    };
    all[svc] = {
      ctv: cleanMap(payload && payload.ctv, defaults.ctv),
      retail: cleanMap(payload && payload.retail, defaults.retail),
    };
    localStorage.setItem(PRICING_CONFIG_KEY, JSON.stringify(all));
    pushHistory({
      action: `Cập nhật giá ${getServiceMeta(svc).label}`,
      email:
        svc === "office365"
          ? `CTV ${formatVnd(all[svc].ctv[365])}/1N | Lẻ ${formatVnd(all[svc].retail[365])}/1N`
          : `CTV ${formatVnd(all[svc].ctv[30])}/1T | Lẻ ${formatVnd(all[svc].retail[30])}/1T`,
      detail: `Đã lưu bảng giá ${getServiceMeta(svc).label} cho 2 luồng CTV & Khách lẻ`,
    });
    return all;
  }

  function getAccountTier(account) {
    if (!account) return "retail";
    if (account.tier === "ctv" || account.tier === "retail") return account.tier;
    const customers = loadCustomers();
    const cust = customers.find(
      (c) =>
        (account.customerId && c.id === account.customerId) ||
        (account.customerName && c.name.toLowerCase() === account.customerName.toLowerCase())
    );
    return cust && cust.tier === "ctv" ? "ctv" : "retail";
  }

  function computePriceForDays(tier, days, customPrice30, serviceKey) {
    const d = Math.max(1, Number(days) || 30);
    const svc = normalizeServiceKey(serviceKey || "gmail");
    const svcPricing = getPricingConfig(svc);
    const table = tier === "ctv" ? svcPricing.ctv : svcPricing.retail;
    if (Number.isFinite(Number(customPrice30)) && Number(customPrice30) > 0) {
      return Math.round(((d / 30) * Number(customPrice30)) / 1000) * 1000;
    }
    if (table[d] !== undefined) return Number(table[d]);
    if (svc === "office365") {
      const baseYear = Number(table[365]) || (tier === "ctv" ? 90000 : 149000);
      return Math.round(((d / 365) * baseYear) / 1000) * 1000;
    }
    const base30 = Number(table[30]) || (tier === "ctv" ? 40000 : 60000);
    return Math.round(((d / 30) * base30) / 1000) * 1000;
  }

  function getDefaultPackageDays(account) {
    const svc = normalizeServiceKey(account && account.service);
    if (svc === "office365") return 365;
    if (svc === "zoom") {
      const td = Number(account && account.totalDays) || 30;
      if (td >= 360) return 365;
      if (td >= 175) return 180;
      if (td >= 85) return 90;
      return 30;
    }
    return 30;
  }

  function getPackageShortLabel(days) {
    if (days >= 360) return "1 NĂM";
    if (days >= 175) return "6 THÁNG";
    if (days >= 85) return "3 THÁNG";
    if (days === 30) return "1 THÁNG";
    return `${days}N`;
  }

  function getCardDisplayPrice(account) {
    const svc = normalizeServiceKey(account && account.service);
    const tier = getAccountTier(account);
    const pkgDays = getDefaultPackageDays(account);
    const amount = computePriceForDays(tier, pkgDays, account && account.customPrice, svc);
    return {
      amount,
      formatted: formatVnd(amount),
      pkgDays,
      periodLabel: getPackageShortLabel(pkgDays),
      tier,
    };
  }

  function formatVnd(amount) {
    return Number(amount || 0).toLocaleString("vi-VN") + "đ";
  }

  global.GmailStore = {
    DAY_MS,
    SERVICES,
    normalizeServiceKey,
    getServiceMeta,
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
    loginCustomerBranch,
    startExactEmailSession,
    getCustomerSession,
    logoutCustomer,
    getCustomerScopedAccounts,
    submitRenewalRequest,
    approveRenewalRequest,
    rejectRenewalRequest,
    clearDemoData,
    hasDemoData,
    exportJsonPayload,
    importJsonPayload,
    getSheetSyncConfig,
    saveSheetSyncConfig,
    mergeSheetSyncData,
    getAdminConfig,
    loginAdmin,
    changeAdminCredentials,
    isAdminLoggedIn,
    logoutAdmin,
    normalizeZaloUrl,
    getContactConfig,
    saveContactConfig,
    getPricingConfig,
    savePricingConfig,
    getAccountTier,
    computePriceForDays,
    getDefaultPackageDays,
    getCardDisplayPrice,
    formatVnd,
  };
})(window);
