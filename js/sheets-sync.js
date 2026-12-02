/**
 * Direct Browser Sync from Public Google Sheets (3 Tabs: Zoom Pro, MS365 CTV, MS365 Retail)
 * - Runs 100% client-side in Admin's browser so passwords/emails never sit in public Git repo.
 */
(function (global) {
  "use strict";

  const DEFAULT_SHEET_URL =
    "https://docs.google.com/spreadsheets/d/16Wq3HNbdy6kC8etVB8ZASnwdyNN_OIylnVLSaUHZ1CE/edit";
  const DEFAULT_SHEET_ID = "16Wq3HNbdy6kC8etVB8ZASnwdyNN_OIylnVLSaUHZ1CE";
  const TAB_GIDS = {
    zoom: "2022807370",
    ms365Ctv: "1746891990",
    ms365Retail: "118920755",
  };

  function extractSheetId(input) {
    const raw = String(input || "").trim();
    if (!raw) return DEFAULT_SHEET_ID;
    const match = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/);
    if (match) return match[1];
    if (/^[a-zA-Z0-9_-]{20,}$/.test(raw)) return raw;
    return DEFAULT_SHEET_ID;
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    const src = String(text || "").replace(/^\uFEFF/, "");

    for (let i = 0; i < src.length; i += 1) {
      const ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') {
            field += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && src[i + 1] === "\n") i += 1;
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  function cleanCell(val) {
    return String(val || "").replace(/\s+/g, " ").trim();
  }

  function slugKey(str) {
    return String(str || "ctv")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, "d")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 32) || "khach";
  }

  function parseTimeStr(raw) {
    const m = cleanCell(raw).match(/(\d{1,2})\s*[h:]\s*(\d{1,2})/i);
    if (!m) return { hour: 0, minute: 0 };
    const hour = Math.min(23, Math.max(0, Number(m[1]) || 0));
    const minute = Math.min(59, Math.max(0, Number(m[2]) || 0));
    return { hour, minute };
  }

  function parseDayMonthYear(raw, fallbackYear) {
    const m = cleanCell(raw).match(/(\d{1,2})\s*[\/\-]\s*(\d{1,2})(?:\s*[\/\-]\s*(\d{2,4}))?/);
    if (!m) return null;
    const day = Number(m[1]);
    const month = Number(m[2]);
    let year = fallbackYear;
    if (m[3]) {
      year = Number(m[3]);
      if (year < 100) year += 2000;
    }
    if (!Number.isFinite(day) || !Number.isFinite(month) || month < 1 || month > 12 || day < 1 || day > 31) {
      return null;
    }
    return { day, month, year, hasExplicitYear: Boolean(m[3]) };
  }

  function toLocalTimestamp(dmy, timeObj) {
    if (!dmy || !Number.isFinite(dmy.year)) return null;
    const h = timeObj ? timeObj.hour : 0;
    const min = timeObj ? timeObj.minute : 0;
    return new Date(dmy.year, dmy.month - 1, dmy.day, h, min, 0, 0).getTime();
  }

  function inferTotalDays(loaiRaw, defaultDays) {
    const s = cleanCell(loaiRaw).toLowerCase();
    if (/1\s*n[aă]m/.test(s)) return 365;
    if (/6\s*th[aá]ng/.test(s)) return 180;
    if (/3\s*th[aá]ng/.test(s)) return 90;
    if (/1\s*th[aá]ng/.test(s)) return 30;
    const dayMatch = s.match(/(\d+)\s*ng[aà]y/);
    if (dayMatch) return Math.max(1, Number(dayMatch[1]) || defaultDays);
    return defaultDays;
  }

  function findHeaderRowIndex(rows, matcherFn) {
    const limit = Math.min(5, rows.length);
    for (let i = 0; i < limit; i += 1) {
      if (matcherFn(rows[i] || [])) return i;
    }
    return 0;
  }

  function parseZoomRows(rows) {
    const hdrIdx = findHeaderRowIndex(rows, (r) =>
      r.some((c) => /mật khẩu|ngày hết hạn/i.test(cleanCell(c)))
    );
    const accounts = [];

    for (let i = hdrIdx + 1; i < rows.length; i += 1) {
      const r = rows[i] || [];
      const email = cleanCell(r[0]);
      if (!email || !email.includes("@")) continue;

      const pass = cleanCell(r[1]);
      const timeStr = cleanCell(r[2]);
      const buyStr = cleanCell(r[3]);
      const renewStr = cleanCell(r[4]);
      const expStr = cleanCell(r[5]);
      const loai = cleanCell(r[6]) || "1 tháng";
      const luuY = cleanCell(r[7]);
      const trangThai = cleanCell(r[8]);
      const portalId = cleanCell(r[9]);

      const totalDays = inferTotalDays(loai, 30);
      const timeObj = parseTimeStr(timeStr);
      let expParsed = parseDayMonthYear(expStr, 2026);
      if (expParsed && !expParsed.hasExplicitYear) {
        const buyParsed = parseDayMonthYear(buyStr, 2025);
        if (buyParsed && buyParsed.month >= 10 && expParsed.month <= 3) {
          expParsed.year = 2027;
        }
      }
      let expiresAt = toLocalTimestamp(expParsed, timeObj);
      if (!expiresAt) {
        const buyParsed = parseDayMonthYear(buyStr, 2026);
        const buyMs = toLocalTimestamp(buyParsed, timeObj);
        expiresAt = buyMs ? buyMs + totalDays * 86400000 : Date.now() + totalDays * 86400000;
      }

      const noteParts = [];
      if (loai) noteParts.push(`Gói: ${loai}`);
      if (renewStr) noteParts.push(`Vào gia hạn: ${renewStr}${timeStr ? ` (${timeStr})` : ""}`);
      if (luuY) noteParts.push(luuY);
      if (trangThai) noteParts.push(trangThai);

      const internalParts = [];
      if (pass) internalParts.push(`MK Zoom: ${pass}`);
      if (buyStr) internalParts.push(`Ngày mua: ${buyStr}`);
      if (portalId) internalParts.push(`Portal ID: ${portalId}`);

      accounts.push({
        id: `gs_zoom_${accounts.length + 1}_${slugKey(email)}`,
        service: "zoom",
        email,
        customerId: "cust_gs_zoom_pro",
        customerName: "Khách Zoom Pro",
        expiresAt,
        totalDays,
        orderCode: portalId || loai,
        customPrice: 0,
        note: noteParts.join(" · "),
        internalNote: internalParts.join(" | "),
        createdAt: Date.now(),
        isDemo: false,
      });
    }

    return {
      accounts,
      customer: {
        id: "cust_gs_zoom_pro",
        name: "Khách Zoom Pro",
        tier: "retail",
        username: "zoompro",
        password: "",
        contact: "",
        channel: "Google Sheet",
        note: "Đồng bộ tự động từ tab Zoom pro",
        createdAt: Date.now(),
        isDemo: false,
      },
    };
  }

  function parseMs365CtvRows(rows) {
    const hdrIdx = findHeaderRowIndex(rows, (r) =>
      r.some((c) => /^username$/i.test(cleanCell(c)))
    );
    const accounts = [];
    const ctvMap = new Map();

    for (let i = hdrIdx + 1; i < rows.length; i += 1) {
      const r = rows[i] || [];
      const email = cleanCell(r[1]);
      if (!email || !email.includes("@")) continue;

      const loai = cleanCell(r[0]) || "1 năm";
      const pass = cleanCell(r[2]);
      const timeStr = cleanCell(r[3]);
      const buyStr = cleanCell(r[4]);
      const renewStr = cleanCell(r[5]);
      const expStr = cleanCell(r[6]);
      const mailTm = cleanCell(r[7]);
      const passTm = cleanCell(r[8]);
      const ctvName = cleanCell(r[9]) || "CTV MS365 (Chưa phân tên)";

      const ctvId = `cust_gs_ctv_${slugKey(ctvName)}`;
      if (!ctvMap.has(ctvId)) {
        ctvMap.set(ctvId, {
          id: ctvId,
          name: ctvName,
          tier: "ctv",
          username: slugKey(ctvName).replace(/_/g, ""),
          password: "",
          contact: "",
          channel: "Google Sheet CTV",
          note: `Nhánh CTV Office 365 (${ctvName})`,
          createdAt: Date.now(),
          isDemo: false,
        });
      }

      const totalDays = inferTotalDays(loai, 365);
      const timeObj = parseTimeStr(timeStr);
      let expParsed = parseDayMonthYear(expStr, 2026);
      let expiresAt = toLocalTimestamp(expParsed, timeObj);
      if (!expiresAt) {
        const buyParsed = parseDayMonthYear(buyStr, 2026);
        const buyMs = toLocalTimestamp(buyParsed, timeObj);
        expiresAt = buyMs ? buyMs + totalDays * 86400000 : Date.now() + totalDays * 86400000;
      }

      const noteParts = [`Gói: ${loai}`];
      if (renewStr) noteParts.push(`Vào gia hạn: ${renewStr}${timeStr ? ` (${timeStr})` : ""}`);

      const internalParts = [];
      if (pass) internalParts.push(`MK: ${pass}`);
      if (mailTm) internalParts.push(`Mail TM: ${mailTm}`);
      if (passTm) internalParts.push(`Pass TM: ${passTm}`);
      if (buyStr) internalParts.push(`Ngày mua: ${buyStr}`);

      accounts.push({
        id: `gs_o365ctv_${accounts.length + 1}_${slugKey(email)}`,
        service: "office365",
        email,
        customerId: ctvId,
        customerName: ctvName,
        expiresAt,
        totalDays,
        orderCode: loai,
        customPrice: 0,
        note: noteParts.join(" · "),
        internalNote: internalParts.join(" | "),
        createdAt: Date.now(),
        isDemo: false,
      });
    }

    return { accounts, customers: Array.from(ctvMap.values()) };
  }

  function parseMs365RetailRows(rows) {
    const hdrIdx = findHeaderRowIndex(rows, (r) =>
      r.some((c) => /^username$/i.test(cleanCell(c)))
    );
    const hostAccounts = [];
    const slotAccounts = [];
    const slotPairs = [
      [8, 9],
      [10, 11],
      [12, 13],
      [14, 15],
      [16, 17],
    ];

    let famIndex = 0;
    for (let i = hdrIdx + 1; i < rows.length; i += 1) {
      const r = rows[i] || [];
      const famEmail = cleanCell(r[1]);
      if (!famEmail || !famEmail.includes("@")) continue;

      famIndex += 1;
      const pass = cleanCell(r[2]);
      const timeStr = cleanCell(r[3]);
      const openStr = cleanCell(r[4]);
      const renewStr = cleanCell(r[5]);
      const expStr = cleanCell(r[6]);
      const mailTm = cleanCell(r[7]);
      const sheetNote = cleanCell(r[19]);
      const famCode = cleanCell(r[26]);
      const newOrderFlag = cleanCell(r[27]);

      const timeObj = parseTimeStr(timeStr);
      const openParsed = parseDayMonthYear(openStr, 2025);
      const renewParsed = parseDayMonthYear(renewStr, 2026);
      const explicitSlotYears = slotPairs
        .map(([dateIdx]) => parseDayMonthYear(cleanCell(r[dateIdx]), null))
        .filter((p) => p && p.hasExplicitYear)
        .map((p) => p.year);

      let famExpParsed = parseDayMonthYear(expStr, 2026);
      if (!famExpParsed && openParsed) {
        let famExpYear = openParsed.year + 1;
        if (!openParsed.hasExplicitYear) {
          if (explicitSlotYears.length > 0) {
            famExpYear = explicitSlotYears[0] + 1;
          } else {
            famExpYear = openParsed.month >= 10 ? 2026 : 2027;
          }
        }
        famExpParsed = { day: openParsed.day, month: openParsed.month, year: famExpYear };
      }
      if (!famExpParsed) {
        const firstSlotParsed = slotPairs
          .map(([dateIdx]) => parseDayMonthYear(cleanCell(r[dateIdx]), null))
          .find(Boolean);
        if (explicitSlotYears.length > 0 && firstSlotParsed) {
          famExpParsed = {
            day: firstSlotParsed.day,
            month: firstSlotParsed.month,
            year: explicitSlotYears[0] + 1,
          };
        } else if (renewParsed) {
          famExpParsed = { ...renewParsed };
        } else {
          famExpParsed = { day: 1, month: 12, year: 2026 };
        }
      }
      const famExpiresAt = toLocalTimestamp(famExpParsed, timeObj) || Date.now() + 365 * 86400000;

      const filledSlots = [];
      slotPairs.forEach(([dateIdx, emailIdx], slotPos) => {
        const slotEmail = cleanCell(r[emailIdx]);
        if (!slotEmail || !slotEmail.includes("@")) return;
        const joinRaw = cleanCell(r[dateIdx]);
        filledSlots.push(`K${slotPos + 1}: ${slotEmail}${joinRaw ? ` (${joinRaw})` : ""}`);

        let joinParsed = parseDayMonthYear(joinRaw, null);
        let slotExpParsed;
        if (joinParsed) {
          let joinYear = joinParsed.year;
          if (!joinParsed.hasExplicitYear) {
            if (famExpParsed.year >= 2027) {
              joinYear = famExpParsed.year - 1;
            } else if (famExpParsed.month >= 10 && joinParsed.month <= 3) {
              joinYear = famExpParsed.year;
            } else if (
              !openStr &&
              !expStr &&
              renewParsed &&
              renewParsed.year === 2026 &&
              renewParsed.month === 12 &&
              joinParsed.month === 12 &&
              joinParsed.day <= 5
            ) {
              joinYear = 2026;
            } else {
              joinYear = famExpParsed.year - 1;
            }
          }
          slotExpParsed = {
            day: joinParsed.day,
            month: joinParsed.month,
            year: joinYear + 1,
          };
        } else {
          slotExpParsed = famExpParsed;
        }

        const slotExpiresAt =
          toLocalTimestamp(slotExpParsed, { hour: 0, minute: 0 }) || famExpiresAt;
        const slotNum = slotPos + 1;

        slotAccounts.push({
          id: `gs_o365slot_${famIndex}_k${slotNum}_${slugKey(slotEmail)}`,
          service: "office365",
          email: slotEmail,
          customerId: "cust_gs_ms365_retail_slots",
          customerName: "Khách lẻ MS365",
          expiresAt: slotExpiresAt,
          totalDays: 365,
          orderCode: `FAM${famIndex}-K${slotNum}`,
          customPrice: 0,
          note: `Slot Khách ${slotNum}/5 · Tham gia: ${joinRaw || "—"} · Hạn Family chủ: ${
            expStr || `${famExpParsed.day}/${famExpParsed.month}/${famExpParsed.year}`
          }`,
          internalNote: [
            `Family chủ: ${famEmail}`,
            pass ? `MK Fam: ${pass}` : "",
            mailTm ? `Mail TM: ${mailTm}` : "",
            famCode ? `Mã Family: ${famCode}` : "",
          ]
            .filter(Boolean)
            .join(" | "),
          createdAt: Date.now(),
          isDemo: false,
        });
      });

      const hostNoteParts = [`Slot: ${filledSlots.length}/5`];
      if (renewStr) hostNoteParts.push(`Vào gia hạn: ${renewStr}${timeStr ? ` (${timeStr})` : ""}`);
      if (sheetNote) hostNoteParts.push(sheetNote);
      if (filledSlots.length > 0) hostNoteParts.push(filledSlots.join("; "));

      hostAccounts.push({
        id: `gs_o365fam_${famIndex}_${slugKey(famEmail)}`,
        service: "office365",
        email: famEmail,
        customerId: "cust_gs_ms365_fam_host",
        customerName: "MS365 Family Chủ",
        expiresAt: famExpiresAt,
        totalDays: 365,
        orderCode: `FAM${famIndex}${newOrderFlag ? ` (${newOrderFlag})` : ""}`,
        customPrice: 0,
        note: hostNoteParts.join(" · "),
        internalNote: [
          pass ? `MK: ${pass}` : "",
          mailTm ? `Mail TM: ${mailTm}` : "",
          openStr ? `Mở fam: ${openStr}` : "",
          famCode ? `Mã Family: ${famCode}` : "",
        ]
          .filter(Boolean)
          .join(" | "),
        createdAt: Date.now(),
        isDemo: false,
      });
    }

    return {
      hostAccounts,
      slotAccounts,
      customers: [
        {
          id: "cust_gs_ms365_fam_host",
          name: "MS365 Family Chủ",
          tier: "retail",
          username: "ms365famchu",
          password: "",
          contact: "",
          channel: "Google Sheet",
          note: "70 tài khoản Family Chủ Office 365",
          createdAt: Date.now(),
          isDemo: false,
        },
        {
          id: "cust_gs_ms365_retail_slots",
          name: "Khách lẻ MS365",
          tier: "retail",
          username: "khachlems365",
          password: "",
          contact: "",
          channel: "Google Sheet",
          note: "Các slot khách lẻ Office 365 tách riêng để tự tra cứu",
          createdAt: Date.now(),
          isDemo: false,
        },
      ],
    };
  }

  async function fetchSheetTabCsv(sheetId, gid) {
    const urls = [
      `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${gid}`,
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`,
    ];
    let lastError = null;
    for (const url of urls) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const text = await res.text();
        if (!text || text.trim().startsWith("<")) {
          throw new Error("Sheet chưa bật quyền xem công khai hoặc trả về HTML.");
        }
        return parseCsv(text);
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error("Không thể tải dữ liệu từ Google Sheet.");
  }

  async function syncFromGoogleSheet(sheetUrlOrId) {
    const sheetId = extractSheetId(sheetUrlOrId);
    const [zoomRows, ctvRows, retailRows] = await Promise.all([
      fetchSheetTabCsv(sheetId, TAB_GIDS.zoom),
      fetchSheetTabCsv(sheetId, TAB_GIDS.ms365Ctv),
      fetchSheetTabCsv(sheetId, TAB_GIDS.ms365Retail),
    ]);

    const zoomRes = parseZoomRows(zoomRows);
    const ctvRes = parseMs365CtvRows(ctvRows);
    const retailRes = parseMs365RetailRows(retailRows);

    const accounts = [
      ...zoomRes.accounts,
      ...ctvRes.accounts,
      ...retailRes.hostAccounts,
      ...retailRes.slotAccounts,
    ];
    const customers = [
      zoomRes.customer,
      ...ctvRes.customers,
      ...retailRes.customers,
    ];

    return {
      sheetId,
      accounts,
      customers,
      stats: {
        zoom: zoomRes.accounts.length,
        o365Ctv: ctvRes.accounts.length,
        o365Fam: retailRes.hostAccounts.length,
        o365Slots: retailRes.slotAccounts.length,
        total: accounts.length,
        branches: customers.length,
      },
    };
  }

  global.SheetSync = {
    DEFAULT_SHEET_URL,
    DEFAULT_SHEET_ID,
    extractSheetId,
    syncFromGoogleSheet,
  };
})(window);
