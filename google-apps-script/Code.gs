/**
 * Google Apps Script Web App — Ghi ngược tự động từ Web Admin vào Google Sheet
 * Hướng dẫn triển khai (1 lần duy nhất):
 * 1. Mở Google Sheet của bạn -> Tiện ích mở rộng (Extensions) -> Apps Script.
 * 2. Xóa code mặc định, dán toàn bộ code này vào và bấm Lưu (Ctrl+S).
 * 3. Bấm Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment) -> chọn Loại: Ứng dụng web (Web app).
 *    - Thực thi dưới dạng (Execute as): Tôi (Me)
 *    - Ai có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
 * 4. Cấp quyền, sao chép URL Web App (dạng https://script.google.com/macros/s/.../exec) và dán vào trang Admin!
 */

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function normalizeEmail(val) {
  return String(val || "").trim().toLowerCase();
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

function upsertZoom(ss, payload) {
  var sheet = ss.getSheetByName("Zoom pro") || ss.getSheets()[0];
  var rowIdx = findRowByColValue(sheet, 1, payload.email, 2);
  var loai = payload.loai || (payload.totalDays ? payload.totalDays + " ngày" : "1 tháng");

  if (rowIdx > 0) {
    if (payload.password) sheet.getRange(rowIdx, 2).setValue(payload.password);
    if (payload.timeStr) sheet.getRange(rowIdx, 3).setValue(payload.timeStr);
    if (payload.renewDateStr) sheet.getRange(rowIdx, 5).setValue(payload.renewDateStr);
    if (payload.expDateStr) sheet.getRange(rowIdx, 6).setValue(payload.expDateStr);
    if (loai) sheet.getRange(rowIdx, 7).setValue(loai);
    if (payload.note) sheet.getRange(rowIdx, 8).setValue(payload.note);
    if (payload.orderCode) sheet.getRange(rowIdx, 10).setValue(payload.orderCode);
    return { tab: sheet.getName(), mode: "updated", row: rowIdx };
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
    payload.action === "renew" ? "Gia hạn từ Web" : "Thêm từ Web",
    payload.orderCode || ""
  ]);
  return { tab: sheet.getName(), mode: "appended", row: sheet.getLastRow() };
}

function upsertMs365Ctv(ss, payload, fallbackBranchName) {
  var sheet = ss.getSheetByName("MS365");
  if (!sheet) return upsertGenericTab(ss, "MS365", payload);

  var headerRow = 2;
  var col1 = String(sheet.getRange(1, 2).getValue() || "").trim().toLowerCase();
  var startRow = col1 === "username" ? 2 : headerRow + 1;
  var rowIdx = findRowByColValue(sheet, 2, payload.email, startRow);
  var loai = payload.loai || (payload.totalDays >= 360 ? "1 năm" : (payload.totalDays || 30) + " ngày");
  var ctvName = payload.customerName || fallbackBranchName || "CTV";

  if (rowIdx > 0) {
    if (loai) sheet.getRange(rowIdx, 1).setValue(loai);
    if (payload.password) sheet.getRange(rowIdx, 3).setValue(payload.password);
    if (payload.timeStr) sheet.getRange(rowIdx, 4).setValue(payload.timeStr);
    if (payload.renewDateStr) sheet.getRange(rowIdx, 6).setValue(payload.renewDateStr);
    if (payload.expDateStr) sheet.getRange(rowIdx, 7).setValue(payload.expDateStr);
    if (ctvName) sheet.getRange(rowIdx, 10).setValue(ctvName);
    return { tab: sheet.getName(), mode: "updated", row: rowIdx };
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
    ctvName
  ]);
  return { tab: sheet.getName(), mode: "appended", row: sheet.getLastRow() };
}

function upsertMs365Retail(ss, payload) {
  var sheet = ss.getSheetByName("Khách lẻ MS365");
  if (!sheet) return upsertMs365Ctv(ss, payload, "Khách lẻ MS365");

  var startRow = String(sheet.getRange(1, 2).getValue() || "").trim().toLowerCase() === "username" ? 2 : 3;

  // Family Host update/append
  if (payload.customerName === "MS365 Family Chủ") {
    var hostRow = findRowByColValue(sheet, 2, payload.email, startRow);
    if (hostRow > 0) {
      if (payload.password) sheet.getRange(hostRow, 3).setValue(payload.password);
      if (payload.timeStr) sheet.getRange(hostRow, 4).setValue(payload.timeStr);
      if (payload.renewDateStr) sheet.getRange(hostRow, 6).setValue(payload.renewDateStr);
      if (payload.expDateStr) sheet.getRange(hostRow, 7).setValue(payload.expDateStr);
      return { tab: sheet.getName(), mode: "updated", row: hostRow };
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
    return { tab: sheet.getName(), mode: "appended", row: sheet.getLastRow() };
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
          var nextDateLabel = payload.expShortStr || payload.expDateStr || "";
          if (nextDateLabel && payload.action === "renew") {
            sheet.getRange(sheetRow, dateCol).setValue(nextDateLabel);
          }
          return { tab: sheet.getName(), mode: "updated_slot", row: sheetRow };
        }
      }
    }
  }

  return upsertMs365Ctv(ss, payload, "Khách lẻ MS365");
}

function upsertGenericTab(ss, tabName, payload) {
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
      "Cập nhật lúc"
    ]);
  }
  var rowIdx = findRowByColValue(sheet, 1, payload.email, 2);
  var nowStr = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || "Asia/Ho_Chi_Minh", "dd/MM/yyyy HH:mm");
  var tierLabel = payload.tier === "ctv" ? "CTV" : "Khách lẻ";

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
    return { tab: sheet.getName(), mode: "updated", row: rowIdx };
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
    nowStr
  ]);
  return { tab: sheet.getName(), mode: "appended", row: sheet.getLastRow() };
}

function doGet(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tabs = ss.getSheets().map(function (s) { return s.getName(); });
    return jsonResponse({ ok: true, sheetName: ss.getName(), tabs: tabs });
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
      var tabs = ss.getSheets().map(function (s) { return s.getName(); });
      return jsonResponse({ ok: true, sheetName: ss.getName(), tabs: tabs });
    }

    if (!payload.email) {
      return jsonResponse({ ok: false, error: "Thiếu email/tài khoản." });
    }

    var svc = String(payload.service || "gmail").toLowerCase();
    var result;
    if (svc === "zoom") {
      result = upsertZoom(ss, payload);
    } else if (svc === "office365") {
      if (payload.customerName === "MS365 Family Chủ" || payload.customerName === "Khách lẻ MS365") {
        result = upsertMs365Retail(ss, payload);
      } else {
        result = upsertMs365Ctv(ss, payload);
      }
    } else {
      result = upsertGenericTab(ss, "Gmail", payload);
    }

    return jsonResponse({ ok: true, result: result });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
