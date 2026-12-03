/**
 * Google Apps Script Web App — Ghi ngược tự động 2 chiều từ Web Admin vào Google Sheet
 * Tính năng:
 * 1. Cập nhật / thêm dòng vào đúng tab ("Zoom pro", "MS365", "Khách lẻ MS365", "Gmail").
 * 2. Chú thích rõ trạng thái "Đã gia hạn +Xn (ngày giờ)" & tô màu xanh nhạt (#d1fae5) dòng vừa gia hạn.
 * 3. Tự động tạo và ghi log vào tab "Lịch sử Gia hạn" (mới nhất nằm ngay dòng 2 trên cùng).
 * 4. (Tùy chọn) Điền email vào NOTIFY_EMAIL bên dưới để nhận thêm email mỗi lần gia hạn.
 */

var NOTIFY_EMAIL = ""; // Tùy chọn: điền Gmail của bạn (vd: "tenban@gmail.com") nếu muốn nhận mail báo gia hạn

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
    if (normalizeEmail(values[i][0]) === cleanTarget) {
      return startRow + i;
    }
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

    if (isRenew) {
      highlightRenewedCells([sheet.getRange(rowIdx, 6), noteCell, statusCell]);
    }
    return { tab: sheet.getName(), mode: isRenew ? "renewed" : "updated", row: rowIdx };
  }

  sheet.appendRow([
    payload.email,
    payload.password || "",
    payload.timeStr || "",
    payload.buyDateStr || "",
    payload.renewDateStr || "",
    payload.expDateStr || "",
    loai,
    payload.note || "",
    stamp,
    payload.orderCode || ""
  ]);
  var newRow = sheet.getLastRow();
  if (isRenew) {
    highlightRenewedCells([sheet.getRange(newRow, 6), sheet.getRange(newRow, 9)]);
  }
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

  // Bảo đảm cột 11 (K) có tiêu đề Nốt gia hạn nếu đang trống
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
    var noteStr = stamp + (payload.note ? " · " + payload.note : "");
    noteCol.setValue(noteStr);
    if (isRenew) {
      highlightRenewedCells([sheet.getRange(rowIdx, 7), noteCol]);
    }
    return { tab: sheet.getName(), mode: isRenew ? "renewed" : "updated", row: rowIdx };
  }

  sheet.appendRow([
    loai,
    payload.email,
    payload.password || "",
    payload.timeStr || "",
    payload.buyDateStr || "",
    payload.renewDateStr || "",
    payload.expDateStr || "",
    "",
    "",
    ctvName,
    stamp + (payload.note ? " · " + payload.note : "")
  ]);
  var newRow = sheet.getLastRow();
  if (isRenew) {
    highlightRenewedCells([sheet.getRange(newRow, 7), sheet.getRange(newRow, 11)]);
  }
  return { tab: sheet.getName(), mode: "appended", row: newRow };
}

function upsertMs365Retail(ss, payload, nowStr) {
  var sheet = ss.getSheetByName("Khách lẻ MS365");
  if (!sheet) return upsertMs365Ctv(ss, payload, nowStr, "Khách lẻ MS365");

  var startRow = String(sheet.getRange(1, 2).getValue() || "").trim().toLowerCase() === "username" ? 2 : 3;
  var isRenew = payload.action === "renew";
  var stamp = buildStatusStamp(payload, nowStr);

  // Family Host update/append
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
      if (isRenew) {
        highlightRenewedCells([sheet.getRange(hostRow, 7), hostNoteCell]);
      }
      return { tab: sheet.getName(), mode: isRenew ? "renewed" : "updated", row: hostRow };
    }
    sheet.appendRow([
      "",
      payload.email,
      payload.password || "",
      payload.timeStr || "",
      payload.buyDateStr || "",
      payload.renewDateStr || "",
      payload.expDateStr || ""
    ]);
    var newHostRow = sheet.getLastRow();
    sheet.getRange(newHostRow, 20).setValue(stamp + (payload.note ? " · " + payload.note : ""));
    if (isRenew) {
      highlightRenewedCells([sheet.getRange(newHostRow, 7), sheet.getRange(newHostRow, 20)]);
    }
    return { tab: sheet.getName(), mode: "appended", row: newHostRow };
  }

  // Individual slot search across Khách 1..5 email cols (10, 12, 14, 16, 18)
  var lastRow = sheet.getLastRow();
  if (lastRow >= startRow) {
    var slotEmailCols = [10, 12, 14, 16, 18];
    var target = normalizeEmail(payload.email);
    var grid = sheet.getRange(startRow, 1, lastRow - startRow + 1, 18).getValues();
    for (var r = 0; r < grid.length; r++) {
      for (var c = 0; c < slotEmailCols.length; c++) {
        var col1Based = slotEmailCols[c];
        if (normalizeEmail(grid[r][col1Based - 1]) === target) {
          var sheetRow = startRow + r;
          var dateCol = col1Based - 1;
          var noteCell = sheet.getRange(sheetRow, 20); // Cột T: Note Office 365
          var prevNote = String(noteCell.getValue() || "").trim();
          var slotTag = "K" + (c + 1) + " (" + payload.email + "): " + stamp + " -> Hạn mới " + (payload.expDateStr || "") + (payload.note ? " [" + payload.note + "]" : "");
          noteCell.setValue(prevNote ? prevNote + " | " + slotTag : slotTag);
          if (isRenew) {
            highlightRenewedCells([
              sheet.getRange(sheetRow, dateCol),
              sheet.getRange(sheetRow, col1Based),
              noteCell
            ]);
          }
          return { tab: sheet.getName(), mode: isRenew ? "renewed_slot" : "updated_slot", row: sheetRow };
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
    sheet.appendRow([
      "Email / Tài khoản",
      "Mật khẩu",
      "Nhánh khách hàng",
      "Luồng",
      "Ngày hết hạn",
      "Giờ",
      "Chu kỳ (ngày)",
      "Mã đơn",
      "Ghi chú",
      "Cập nhật lúc",
      "Trạng thái gia hạn"
    ]);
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
    if (isRenew) {
      highlightRenewedCells([sheet.getRange(rowIdx, 5), sheet.getRange(rowIdx, 11)]);
    }
    return { tab: sheet.getName(), mode: isRenew ? "renewed" : "updated", row: rowIdx };
  }

  sheet.appendRow([
    payload.email,
    payload.password || "",
    payload.customerName || "Khách lẻ",
    tierLabel,
    payload.expDateStr || "",
    payload.timeStr || "",
    payload.totalDays || 30,
    payload.orderCode || "",
    payload.note || "",
    nowStr,
    stamp
  ]);
  var newRow = sheet.getLastRow();
  if (isRenew) {
    highlightRenewedCells([sheet.getRange(newRow, 5), sheet.getRange(newRow, 11)]);
  }
  return { tab: sheet.getName(), mode: "appended", row: newRow };
}

function appendRenewalLog(ss, payload, result, nowStr) {
  var logName = "Lịch sử Gia hạn";
  var logSheet = ss.getSheetByName(logName);
  if (!logSheet) {
    logSheet = ss.insertSheet(logName, 0);
    var header = logSheet.getRange(1, 1, 1, 9);
    header.setValues([[
      "Thời gian",
      "Hành động",
      "Dịch vụ",
      "Email / Tài khoản",
      "Nhánh / CTV",
      "Số ngày (+)",
      "Hạn mới",
      "Nốt / Ghi chú",
      "Tab gốc & Dòng"
    ]]);
    header.setFontWeight("bold").setBackground("#0f172a").setFontColor("#ffffff");
    logSheet.setFrozenRows(1);
  }

  var isRenew = payload.action === "renew";
  var actionLabel = isRenew
    ? "Gia hạn +" + (payload.addedDays || payload.totalDays || 30) + " ngày"
    : (result && result.mode === "appended" ? "Thêm tài khoản mới" : "Cập nhật từ Web");
  var svcLabel = String(payload.service || "gmail").toUpperCase();
  var daysCol = isRenew ? "+" + (payload.addedDays || payload.totalDays || 30) + " ngày" : (payload.totalDays || 30) + " ngày";
  var tabRef = result ? result.tab + " (dòng " + result.row + ")" : "";

  logSheet.insertRowBefore(2);
  var logRow = logSheet.getRange(2, 1, 1, 9);
  logRow.setValues([[
    nowStr,
    actionLabel,
    svcLabel,
    payload.email,
    payload.customerName || "Khách lẻ",
    daysCol,
    (payload.expDateStr || "") + (payload.timeStr ? " " + payload.timeStr : ""),
    payload.note || "",
    tabRef
  ]]);
  logRow.setBackground(isRenew ? "#ecfdf5" : "#ffffff").setFontWeight("normal").setFontColor("#0f172a");
}

function sendOptionalEmailAlert(payload, result, nowStr) {
  if (!NOTIFY_EMAIL || payload.action !== "renew") return;
  try {
    var d = payload.addedDays || payload.totalDays || 30;
    var subject = "[Gia hạn +" + d + "n] " + payload.email + " (" + String(payload.service || "").toUpperCase() + ")";
    var body =
      "Hệ thống vừa ghi nhận GIA HẠN thành công lúc " + nowStr + ":\n\n" +
      "- Tài khoản: " + payload.email + "\n" +
      "- Dịch vụ: " + String(payload.service || "").toUpperCase() + "\n" +
      "- Nhánh / CTV: " + (payload.customerName || "Khách lẻ") + "\n" +
      "- Cộng thêm: +" + d + " ngày\n" +
      "- Hạn mới: " + (payload.expDateStr || "") + " " + (payload.timeStr || "") + "\n" +
      "- Ghi chú: " + (payload.note || "(không có)") + "\n" +
      "- Đã cập nhật vào tab: " + (result ? result.tab + " dòng " + result.row : "") + " và ghi vào tab 'Lịch sử Gia hạn'.";
    MailApp.sendEmail(NOTIFY_EMAIL, subject, body);
  } catch (_) {}
}

function doGet() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    return jsonResponse({
      ok: true,
      sheetName: ss.getName(),
      tabs: ss.getSheets().map(function (s) { return s.getName(); })
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var payload = JSON.parse(raw);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (payload.action === "ping") {
      return jsonResponse({
        ok: true,
        sheetName: ss.getName(),
        tabs: ss.getSheets().map(function (s) { return s.getName(); })
      });
    }

    if (!payload.email) {
      return jsonResponse({ ok: false, error: "Thiếu email/tài khoản." });
    }

    var nowStr = getNowVnStr(ss);
    var svc = String(payload.service || "gmail").toLowerCase();
    var result;
    if (svc === "zoom") {
      result = upsertZoom(ss, payload, nowStr);
    } else if (svc === "office365") {
      if (payload.customerName === "MS365 Family Chủ" || payload.customerName === "Khách lẻ MS365") {
        result = upsertMs365Retail(ss, payload, nowStr);
      } else {
        result = upsertMs365Ctv(ss, payload, nowStr);
      }
    } else {
      result = upsertGenericTab(ss, "Gmail", payload, nowStr);
    }

    appendRenewalLog(ss, payload, result, nowStr);
    sendOptionalEmailAlert(payload, result, nowStr);

    return jsonResponse({ ok: true, result: result, logTab: "Lịch sử Gia hạn" });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
