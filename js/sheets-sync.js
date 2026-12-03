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

  function inferBuyTimestamp(buyStr, expiresAt, totalDays, timeObj, nowMs, rowOrder) {
    const dayMs = 86400000;
    const orderTieMs = (Number(rowOrder) || 0) * 100;
    if (expiresAt > nowMs + 10 * 365 * dayMs) {
      return { createdAt: 1 + orderTieMs, hasBuyDate: true };
    }
    const parsed = parseDayMonthYear(buyStr, null);

    if (parsed) {
      if (parsed.hasExplicitYear) {
        let cand = toLocalTimestamp(parsed, timeObj);
        if (cand && cand > nowMs + 12 * 3600000 && parsed.year > 2024) {
          cand = toLocalTimestamp({ ...parsed, year: parsed.year - 1 }, timeObj);
        }
        if (cand) return { createdAt: Math.min(nowMs, cand) + orderTieMs, hasBuyDate: true };
      } else {
        const expDate = new Date(expiresAt);
        const expYear = expDate.getFullYear();
        const targetMs = expiresAt - Math.max(1, totalDays || 30) * dayMs;
        let bestTs = null;
        let bestDist = Infinity;

        [expYear - 1, expYear, expYear + 1].forEach((yr) => {
          const ts = toLocalTimestamp({ day: parsed.day, month: parsed.month, year: yr }, timeObj);
          if (!ts || ts > nowMs + 12 * 3600000) return;
          const dist = Math.abs(ts - targetMs);
          if (dist < bestDist) {
            bestDist = dist;
            bestTs = ts;
          }
        });

        if (bestTs) return { createdAt: Math.min(nowMs, bestTs) + orderTieMs, hasBuyDate: true };
      }
    }

    const est = Math.min(nowMs - 60000, expiresAt - Math.max(1, totalDays || 30) * dayMs);
    return { createdAt: Math.max(0, est) + orderTieMs, hasBuyDate: false };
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

      const nowMs = Date.now();
      const buyInfo = inferBuyTimestamp(buyStr, expiresAt, totalDays, timeObj, nowMs, i);

      accounts.push({
        id: `gs_zoom_${accounts.length + 1}_${slugKey(email)}`,
        service: "zoom",
        email,
        accountPassword: pass,
        customerId: "cust_gs_zoom_pro",
        customerName: "Khách Zoom Pro",
        expiresAt,
        totalDays,
        orderCode: portalId || loai,
        customPrice: 0,
        note: noteParts.join(" · "),
        internalNote: internalParts.join(" | "),
        createdAt: buyInfo.createdAt,
        hasBuyDate: buyInfo.hasBuyDate,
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

      const buyInfo = inferBuyTimestamp(buyStr, expiresAt, totalDays, timeObj, Date.now(), i);

      accounts.push({
        id: `gs_o365ctv_${accounts.length + 1}_${slugKey(email)}`,
        service: "office365",
        email,
        accountPassword: pass,
        customerId: ctvId,
        customerName: ctvName,
        expiresAt,
        totalDays,
        orderCode: loai,
        customPrice: 0,
        note: noteParts.join(" · "),
        internalNote: internalParts.join(" | "),
        createdAt: buyInfo.createdAt,
        hasBuyDate: buyInfo.hasBuyDate,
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

      const hasExplicit2026 = explicitSlotYears.some((y) => y >= 2026);
      const hasExplicit2025 = explicitSlotYears.includes(2025);

      const filledSlots = [];
      slotPairs.forEach(([dateIdx, emailIdx], slotPos) => {
        const slotEmail = cleanCell(r[emailIdx]);
        if (!slotEmail || !slotEmail.includes("@")) return;
        const joinRaw = cleanCell(r[dateIdx]);
        filledSlots.push(`K${slotPos + 1}: ${slotEmail}${joinRaw ? ` (${joinRaw})` : ""}`);

        let joinParsed = parseDayMonthYear(joinRaw, null);
        let slotExpParsed;
        let resolvedJoinStr = joinRaw;
        if (joinParsed) {
          if (joinParsed.hasExplicitYear && joinParsed.year >= 2027) {
            slotExpParsed = {
              day: joinParsed.day,
              month: joinParsed.month,
              year: joinParsed.year,
            };
            resolvedJoinStr = `${joinParsed.day}/${joinParsed.month}/${joinParsed.year - 1}`;
          } else {
            let joinYear = joinParsed.year;
            if (!joinParsed.hasExplicitYear) {
              if (hasExplicit2026 && !hasExplicit2025) {
                joinYear = 2026;
              } else if (famExpParsed.year >= 2027) {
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
          }
        } else {
          slotExpParsed = famExpParsed;
        }

        const slotExpiresAt =
          toLocalTimestamp(slotExpParsed, { hour: 0, minute: 0 }) || famExpiresAt;
        const slotNum = slotPos + 1;
        const nowMs = Date.now();
        const slotBuyInfo = inferBuyTimestamp(
          resolvedJoinStr,
          slotExpiresAt,
          365,
          { hour: 0, minute: 0 },
          nowMs,
          i * 10 + slotNum
        );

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
          createdAt: slotBuyInfo.createdAt,
          hasBuyDate: slotBuyInfo.hasBuyDate,
          isDemo: false,
        });
      });

      const hostNoteParts = [`Slot: ${filledSlots.length}/5`];
      if (renewStr) hostNoteParts.push(`Vào gia hạn: ${renewStr}${timeStr ? ` (${timeStr})` : ""}`);
      if (sheetNote) hostNoteParts.push(sheetNote);
      if (filledSlots.length > 0) hostNoteParts.push(filledSlots.join("; "));

      const hostBuyInfo = inferBuyTimestamp(openStr, famExpiresAt, 365, timeObj, Date.now(), i * 10);

      hostAccounts.push({
        id: `gs_o365fam_${famIndex}_${slugKey(famEmail)}`,
        service: "office365",
        email: famEmail,
        accountPassword: pass,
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
        createdAt: hostBuyInfo.createdAt,
        hasBuyDate: hostBuyInfo.hasBuyDate,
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

  function formatSheetDatesFromMs(expiresAt, createdAt) {
    const exp = new Date(Number(expiresAt) || Date.now());
    const now = new Date(Number(createdAt) || Date.now());
    const p2 = (n) => String(n).padStart(2, "0");
    return {
      expDateStr: `${p2(exp.getDate())}/${p2(exp.getMonth() + 1)}/${exp.getFullYear()}`,
      expShortStr: `${exp.getDate()}/${exp.getMonth() + 1}`,
      timeStr: `${exp.getHours()}h${p2(exp.getMinutes())}`,
      buyDateStr: `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}`,
      renewDateStr: `${p2(now.getDate())}/${p2(now.getMonth() + 1)}/${now.getFullYear()}`,
    };
  }

  function extractPasswordHint(acc) {
    if (acc && acc.accountPassword) return String(acc.accountPassword).trim();
    const internal = String((acc && acc.internalNote) || "");
    const m = internal.match(/MK(?:\s+(?:Zoom|Fam))?\s*:\s*([^|\r\n]+)/i);
    return m ? m[1].trim() : "";
  }

  async function postToAppsScript(appsScriptUrl, payload) {
    const cleanUrl = String(appsScriptUrl || "").trim();
    if (!/^https:\/\/script\.google\.com\/macros\//i.test(cleanUrl)) {
      throw new Error("URL Apps Script phải bắt đầu bằng https://script.google.com/macros/...");
    }
    const res = await fetch(cleanUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow",
    });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (_) {
      throw new Error("Apps Script chưa trả về JSON hợp lệ (kiểm tra quyền truy cập: Bất kỳ ai / Anyone).");
    }
    if (!data || !data.ok) {
      throw new Error((data && data.error) || "Apps Script báo lỗi không xác định.");
    }
    return data;
  }

  async function pingAppsScript(appsScriptUrl) {
    return postToAppsScript(appsScriptUrl, { action: "ping" });
  }

  async function pushAccountToGoogleSheet(account, actionType, appsScriptUrl, extraOpts) {
    if (!account || !account.email) return null;
    const dates = formatSheetDatesFromMs(account.expiresAt, account.createdAt);
    const tier =
      global.GmailStore && global.GmailStore.getAccountTier
        ? global.GmailStore.getAccountTier(account)
        : "retail";
    const loai =
      account.totalDays >= 360
        ? "1 năm"
        : account.totalDays >= 175
        ? "6 tháng"
        : account.totalDays >= 85
        ? "3 tháng"
        : account.totalDays >= 28 && account.totalDays <= 32
        ? "1 tháng"
        : `${account.totalDays || 30} ngày`;

    const addedDays =
      extraOpts && Number(extraOpts.addedDays) > 0
        ? Math.round(Number(extraOpts.addedDays))
        : 0;

    return postToAppsScript(appsScriptUrl, {
      action: actionType || "upsert",
      service: account.service || "gmail",
      email: account.email,
      password: extractPasswordHint(account),
      customerName: account.customerName || "Khách lẻ",
      tier,
      totalDays: account.totalDays || 30,
      addedDays,
      loai,
      orderCode: account.orderCode || "",
      note: (extraOpts && extraOpts.note) || account.note || "",
      expDateStr: dates.expDateStr,
      expShortStr: dates.expShortStr,
      timeStr: dates.timeStr,
      buyDateStr: dates.buyDateStr,
      renewDateStr: dates.renewDateStr,
    });
  }

  const APPS_SCRIPT_CODE = `var NOTIFY_EMAIL = ""; // Tùy chọn: điền Gmail của bạn nếu muốn nhận mail mỗi lần gia hạn

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function normalizeEmail(val) {
  return String(val || "").trim().toLowerCase();
}

function getNowVnStr(ss) {
  var tz = (ss && ss.getSpreadsheetTimeZone()) || "Asia/Ho_Chi_Minh";
  return Utilities.formatDate(new Date(), tz, "dd/MM/yyyy HH:mm");
}

function highlightRenewedCells(ranges) {
  for (var i = 0; i < ranges.length; i++) {
    if (ranges[i]) ranges[i].setBackground("#d1fae5");
  }
}

function findRowByColValue(sheet, col1Based, targetEmail, startRow) {
  var lastRow = sheet.getLastRow();
  if (lastRow < startRow) return -1;
  var values = sheet.getRange(startRow, col1Based, lastRow - startRow + 1, 1).getValues();
  var cleanTarget = normalizeEmail(targetEmail);
  for (var i = 0; i < values.length; i++) {
    if (normalizeEmail(values[i][0]) === cleanTarget) return startRow + i;
  }
  return -1;
}

function buildStatusStamp(payload, nowStr) {
  if (payload.action === "renew") {
    var d = payload.addedDays || payload.totalDays || 30;
    return "Đã gia hạn +" + d + "n (" + nowStr + ")";
  }
  return "Cập nhật từ Web (" + nowStr + ")";
}

function upsertZoom(ss, payload, nowStr) {
  var sheet = ss.getSheetByName("Zoom pro") || ss.getSheets()[0];
  var rowIdx = findRowByColValue(sheet, 1, payload.email, 2);
  var loai = payload.loai || (payload.totalDays ? payload.totalDays + " ngày" : "1 tháng");
  var stamp = buildStatusStamp(payload, nowStr);
  var isRenew = payload.action === "renew";
  if (rowIdx > 0) {
    if (payload.password) sheet.getRange(rowIdx, 2).setValue(payload.password);
    if (payload.timeStr) sheet.getRange(rowIdx, 3).setValue(payload.timeStr);
    if (payload.renewDateStr) sheet.getRange(rowIdx, 5).setValue(payload.renewDateStr);
    if (payload.expDateStr) sheet.getRange(rowIdx, 6).setValue(payload.expDateStr);
    if (loai) sheet.getRange(rowIdx, 7).setValue(loai);
    var noteCell = sheet.getRange(rowIdx, 8);
    if (isRenew) {
      var prevNote = String(noteCell.getValue() || "").trim();
      var renewNoteText = payload.note ? payload.note + " (" + stamp + ")" : stamp;
      noteCell.setValue(prevNote && prevNote.indexOf(renewNoteText) === -1 ? prevNote + " | " + renewNoteText : renewNoteText);
    } else if (payload.note) {
      noteCell.setValue(payload.note);
    }
    var statusCell = sheet.getRange(rowIdx, 9);
    statusCell.setValue(stamp);
    if (payload.orderCode) sheet.getRange(rowIdx, 10).setValue(payload.orderCode);
    if (isRenew) highlightRenewedCells([sheet.getRange(rowIdx, 6), noteCell, statusCell]);
    return { tab: sheet.getName(), mode: isRenew ? "renewed" : "updated", row: rowIdx };
  }
  sheet.appendRow([
    payload.email, payload.password || "", payload.timeStr || "",
    payload.buyDateStr || "", payload.renewDateStr || "", payload.expDateStr || "",
    loai, payload.note || "", stamp, payload.orderCode || ""
  ]);
  var newRow = sheet.getLastRow();
  if (isRenew) highlightRenewedCells([sheet.getRange(newRow, 6), sheet.getRange(newRow, 9)]);
  return { tab: sheet.getName(), mode: "appended", row: newRow };
}

function upsertMs365Ctv(ss, payload, nowStr, fallbackBranchName) {
  var sheet = ss.getSheetByName("MS365");
  if (!sheet) return upsertGenericTab(ss, "MS365", payload, nowStr);
  var col1 = String(sheet.getRange(1, 2).getValue() || "").trim().toLowerCase();
  var headerRow = col1 === "username" ? 1 : 2;
  var startRow = headerRow + 1;
  var rowIdx = findRowByColValue(sheet, 2, payload.email, startRow);
  var loai = payload.loai || (payload.totalDays >= 360 ? "1 năm" : (payload.totalDays || 30) + " ngày");
  var ctvName = payload.customerName || fallbackBranchName || "CTV";
  var isRenew = payload.action === "renew";
  var stamp = buildStatusStamp(payload, nowStr);
  if (!String(sheet.getRange(headerRow, 11).getValue() || "").trim()) {
    sheet.getRange(headerRow, 11).setValue("Nốt gia hạn");
  }
  if (rowIdx > 0) {
    if (loai) sheet.getRange(rowIdx, 1).setValue(loai);
    if (payload.password) sheet.getRange(rowIdx, 3).setValue(payload.password);
    if (payload.timeStr) sheet.getRange(rowIdx, 4).setValue(payload.timeStr);
    if (payload.renewDateStr) sheet.getRange(rowIdx, 6).setValue(payload.renewDateStr);
    if (payload.expDateStr) sheet.getRange(rowIdx, 7).setValue(payload.expDateStr);
    if (ctvName) sheet.getRange(rowIdx, 10).setValue(ctvName);
    var noteCol = sheet.getRange(rowIdx, 11);
    noteCol.setValue(stamp + (payload.note ? " · " + payload.note : ""));
    if (isRenew) highlightRenewedCells([sheet.getRange(rowIdx, 7), noteCol]);
    return { tab: sheet.getName(), mode: isRenew ? "renewed" : "updated", row: rowIdx };
  }
  sheet.appendRow([
    loai, payload.email, payload.password || "", payload.timeStr || "",
    payload.buyDateStr || "", payload.renewDateStr || "", payload.expDateStr || "", "", "", ctvName,
    stamp + (payload.note ? " · " + payload.note : "")
  ]);
  var newRow = sheet.getLastRow();
  if (isRenew) highlightRenewedCells([sheet.getRange(newRow, 7), sheet.getRange(newRow, 11)]);
  return { tab: sheet.getName(), mode: "appended", row: newRow };
}

function upsertMs365Retail(ss, payload, nowStr) {
  var sheet = ss.getSheetByName("Khách lẻ MS365");
  if (!sheet) return upsertMs365Ctv(ss, payload, nowStr, "Khách lẻ MS365");
  var startRow = String(sheet.getRange(1, 2).getValue() || "").trim().toLowerCase() === "username" ? 2 : 3;
  var isRenew = payload.action === "renew";
  var stamp = buildStatusStamp(payload, nowStr);
  if (payload.customerName === "MS365 Family Chủ") {
    var hostRow = findRowByColValue(sheet, 2, payload.email, startRow);
    if (hostRow > 0) {
      if (payload.password) sheet.getRange(hostRow, 3).setValue(payload.password);
      if (payload.timeStr) sheet.getRange(hostRow, 4).setValue(payload.timeStr);
      if (payload.renewDateStr) sheet.getRange(hostRow, 6).setValue(payload.renewDateStr);
      if (payload.expDateStr) sheet.getRange(hostRow, 7).setValue(payload.expDateStr);
      var hostNoteCell = sheet.getRange(hostRow, 20);
      var prevHostNote = String(hostNoteCell.getValue() || "").trim();
      var hostStamp = stamp + " -> Hạn mới " + (payload.expDateStr || "") + (payload.note ? " (" + payload.note + ")" : "");
      hostNoteCell.setValue(prevHostNote ? prevHostNote + " | " + hostStamp : hostStamp);
      if (isRenew) highlightRenewedCells([sheet.getRange(hostRow, 7), hostNoteCell]);
      return { tab: sheet.getName(), mode: isRenew ? "renewed" : "updated", row: hostRow };
    }
    sheet.appendRow(["", payload.email, payload.password || "", payload.timeStr || "", payload.buyDateStr || "", payload.renewDateStr || "", payload.expDateStr || ""]);
    var newHostRow = sheet.getLastRow();
    sheet.getRange(newHostRow, 20).setValue(stamp + (payload.note ? " · " + payload.note : ""));
    if (isRenew) highlightRenewedCells([sheet.getRange(newHostRow, 7), sheet.getRange(newHostRow, 20)]);
    return { tab: sheet.getName(), mode: "appended", row: newHostRow };
  }
  var lastRow = sheet.getLastRow();
  if (lastRow >= startRow) {
    var slotCols = [10, 12, 14, 16, 18];
    var target = normalizeEmail(payload.email);
    var grid = sheet.getRange(startRow, 1, lastRow - startRow + 1, 18).getValues();
    for (var r = 0; r < grid.length; r++) {
      for (var c = 0; c < slotCols.length; c++) {
        if (normalizeEmail(grid[r][slotCols[c] - 1]) === target) {
          var sRow = startRow + r;
          var noteCell = sheet.getRange(sRow, 20);
          var prevNote = String(noteCell.getValue() || "").trim();
          var slotTag = "K" + (c + 1) + " (" + payload.email + "): " + stamp + " -> Hạn mới " + (payload.expDateStr || "") + (payload.note ? " [" + payload.note + "]" : "");
          noteCell.setValue(prevNote ? prevNote + " | " + slotTag : slotTag);
          if (isRenew) highlightRenewedCells([sheet.getRange(sRow, slotCols[c] - 1), sheet.getRange(sRow, slotCols[c]), noteCell]);
          return { tab: sheet.getName(), mode: isRenew ? "renewed_slot" : "updated_slot", row: sRow };
        }
      }
    }
  }
  return upsertMs365Ctv(ss, payload, nowStr, "Khách lẻ MS365");
}

function upsertGenericTab(ss, tabName, payload, nowStr) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
    sheet.appendRow(["Email / Tài khoản", "Mật khẩu", "Nhánh khách hàng", "Luồng", "Ngày hết hạn", "Giờ", "Chu kỳ (ngày)", "Mã đơn", "Ghi chú", "Cập nhật lúc", "Trạng thái gia hạn"]);
  }
  var rowIdx = findRowByColValue(sheet, 1, payload.email, 2);
  var tierLabel = payload.tier === "ctv" ? "CTV" : "Khách lẻ";
  var stamp = buildStatusStamp(payload, nowStr);
  var isRenew = payload.action === "renew";
  if (rowIdx > 0) {
    if (payload.password) sheet.getRange(rowIdx, 2).setValue(payload.password);
    sheet.getRange(rowIdx, 3).setValue(payload.customerName || "Khách lẻ");
    sheet.getRange(rowIdx, 4).setValue(tierLabel);
    sheet.getRange(rowIdx, 5).setValue(payload.expDateStr || "");
    sheet.getRange(rowIdx, 6).setValue(payload.timeStr || "");
    sheet.getRange(rowIdx, 7).setValue(payload.totalDays || 30);
    sheet.getRange(rowIdx, 8).setValue(payload.orderCode || "");
    sheet.getRange(rowIdx, 9).setValue(payload.note || "");
    sheet.getRange(rowIdx, 10).setValue(nowStr);
    sheet.getRange(rowIdx, 11).setValue(stamp);
    if (isRenew) highlightRenewedCells([sheet.getRange(rowIdx, 5), sheet.getRange(rowIdx, 11)]);
    return { tab: sheet.getName(), mode: isRenew ? "renewed" : "updated", row: rowIdx };
  }
  sheet.appendRow([payload.email, payload.password || "", payload.customerName || "Khách lẻ", tierLabel, payload.expDateStr || "", payload.timeStr || "", payload.totalDays || 30, payload.orderCode || "", payload.note || "", nowStr, stamp]);
  var newRow = sheet.getLastRow();
  if (isRenew) highlightRenewedCells([sheet.getRange(newRow, 5), sheet.getRange(newRow, 11)]);
  return { tab: sheet.getName(), mode: "appended", row: newRow };
}

function appendRenewalLog(ss, payload, result, nowStr) {
  var logName = "Lịch sử Gia hạn";
  var logSheet = ss.getSheetByName(logName);
  if (!logSheet) {
    logSheet = ss.insertSheet(logName, 0);
    var header = logSheet.getRange(1, 1, 1, 9);
    header.setValues([["Thời gian", "Hành động", "Dịch vụ", "Email / Tài khoản", "Nhánh / CTV", "Số ngày (+)", "Hạn mới", "Nốt / Ghi chú", "Tab gốc & Dòng"]]);
    header.setFontWeight("bold").setBackground("#0f172a").setFontColor("#ffffff");
    logSheet.setFrozenRows(1);
  }
  var isRenew = payload.action === "renew";
  var actionLabel = isRenew ? "Gia hạn +" + (payload.addedDays || payload.totalDays || 30) + " ngày" : (result && result.mode === "appended" ? "Thêm tài khoản mới" : "Cập nhật từ Web");
  var daysCol = isRenew ? "+" + (payload.addedDays || payload.totalDays || 30) + " ngày" : (payload.totalDays || 30) + " ngày";
  logSheet.insertRowBefore(2);
  var logRow = logSheet.getRange(2, 1, 1, 9);
  logRow.setValues([[nowStr, actionLabel, String(payload.service || "gmail").toUpperCase(), payload.email, payload.customerName || "Khách lẻ", daysCol, (payload.expDateStr || "") + (payload.timeStr ? " " + payload.timeStr : ""), payload.note || "", result ? result.tab + " (dòng " + result.row + ")" : ""]]);
  logRow.setBackground(isRenew ? "#ecfdf5" : "#ffffff").setFontWeight("normal").setFontColor("#0f172a");
}

function sendOptionalEmailAlert(payload, result, nowStr) {
  if (!NOTIFY_EMAIL || payload.action !== "renew") return;
  try {
    var d = payload.addedDays || payload.totalDays || 30;
    var subject = "[Gia hạn +" + d + "n] " + payload.email;
    var body = "Hệ thống vừa ghi nhận GIA HẠN lúc " + nowStr + ":\\n- Email: " + payload.email + "\\n- Cộng thêm: +" + d + " ngày\\n- Hạn mới: " + (payload.expDateStr || "") + " " + (payload.timeStr || "") + "\\n- Ghi chú: " + (payload.note || "—") + "\\n- Tab: " + (result ? result.tab + " dòng " + result.row : "");
    MailApp.sendEmail(NOTIFY_EMAIL, subject, body);
  } catch (_) {}
}

function doGet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return jsonResponse({ ok: true, sheetName: ss.getName(), tabs: ss.getSheets().map(function (s) { return s.getName(); }) });
}

function doPost(e) {
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (payload.action === "ping") {
      return jsonResponse({ ok: true, sheetName: ss.getName(), tabs: ss.getSheets().map(function (s) { return s.getName(); }) });
    }
    if (!payload.email) return jsonResponse({ ok: false, error: "Thiếu email/tài khoản." });
    var nowStr = getNowVnStr(ss);
    var svc = String(payload.service || "gmail").toLowerCase();
    var result = svc === "zoom"
      ? upsertZoom(ss, payload, nowStr)
      : svc === "office365"
      ? ((payload.customerName === "MS365 Family Chủ" || payload.customerName === "Khách lẻ MS365") ? upsertMs365Retail(ss, payload, nowStr) : upsertMs365Ctv(ss, payload, nowStr))
      : upsertGenericTab(ss, "Gmail", payload, nowStr);
    appendRenewalLog(ss, payload, result, nowStr);
    sendOptionalEmailAlert(payload, result, nowStr);
    return jsonResponse({ ok: true, result: result, logTab: "Lịch sử Gia hạn" });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}`;

  global.SheetSync = {
    DEFAULT_SHEET_URL,
    DEFAULT_SHEET_ID,
    APPS_SCRIPT_CODE,
    extractSheetId,
    syncFromGoogleSheet,
    pingAppsScript,
    pushAccountToGoogleSheet,
  };
})(window);
