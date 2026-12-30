/**
 * Silver Cow: shared feedback, stored in a Google Sheet.
 *
 * Setup
 * 1. Create a Google Sheet. Open Extensions > Apps Script and paste this file.
 * 2. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone.
 * 3. Copy the web app URL and paste it into FEEDBACK_API near the top of index.js.
 * 4. New feedback arrives with "approved" = TRUE. To hide one, change it to FALSE in the sheet.
 *
 * Phone and email are saved in the sheet only. They are never sent back to the website.
 */
var SHEET = "Feedback";

function sheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var s = book.getSheetByName(SHEET);
  if (!s) {
    s = book.insertSheet(SHEET);
    s.appendRow(["time", "name", "profession", "phone", "email", "rating", "message", "approved"]);
  }
  return s;
}

function doPost(e) {
  var d = JSON.parse(e.postData.contents);
  var rating = Math.round(Number(d.rating));
  if (!d.name || !d.msg || !(rating >= 1 && rating <= 5)) {
    return json_({ ok: false });
  }
  var clip = function (v, n) { return String(v || "").slice(0, n); };
  // A leading ' stops the sheet from treating text as a formula
  var safe = function (v, n) { return "'" + clip(v, n); };
  sheet_().appendRow([new Date(), safe(d.name, 80), safe(d.job, 80), safe(d.phone, 40), safe(d.email, 120), rating, safe(d.msg, 1000), true]);
  return json_({ ok: true });
}

function doGet() {
  var rows = sheet_().getDataRange().getValues().slice(1);
  var out = [];
  rows.forEach(function (r) {
    if (r[7] !== true) return;
    out.push({
      name: String(r[1]), job: String(r[2]), rating: Number(r[5]), msg: String(r[6]),
      date: Utilities.formatDate(new Date(r[0]), "UTC", "yyyy-MM-dd")
    });
  });
  return json_(out.reverse());
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
