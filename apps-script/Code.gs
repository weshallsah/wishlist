/**
 * Wish List — Google Apps Script backend.
 *
 * Paste this into Extensions → Apps Script inside your Google Sheet,
 * then deploy as a Web app (execute as Me, access: Anyone).
 * Full steps are in the project README.
 */

var SHEET_NAME = 'Wishlist';
var HEADERS = ['Id', 'Item', 'Price', 'Link', 'Priority', 'Bought', 'Added'];

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  var firstCell = sheet.getRange(1, 1).getValue();
  if (firstCell !== HEADERS[0]) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function rowToItem_(row) {
  return {
    id: String(row[0]),
    name: String(row[1]),
    price: row[2] === null || row[2] === undefined ? '' : String(row[2]),
    link: String(row[3] || ''),
    priority: String(row[4] || 'medium'),
    bought: row[5] === true || String(row[5]).toUpperCase() === 'TRUE',
    added:
      row[6] instanceof Date
        ? Utilities.formatDate(row[6], Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : String(row[6] || ''),
  };
}

function itemToRow_(item) {
  return [
    item.id,
    item.name,
    item.price === null || item.price === undefined ? '' : String(item.price),
    item.link || '',
    item.priority || 'medium',
    item.bought === true,
    item.added || '',
  ];
}

function listItems_() {
  var sheet = getSheet_();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  return values
    .filter(function (row) {
      return row[0] !== '';
    })
    .map(rowToItem_);
}

function findRowById_(sheet, id) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2;
  }
  return -1;
}

function json_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet() {
  try {
    return json_({ ok: true, items: listItems_() });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var body = JSON.parse(e.postData.contents);
    var sheet = getSheet_();
    var item = body.item || {};

    if (body.action === 'add') {
      if (!item.id) item.id = Utilities.getUuid();
      sheet.appendRow(itemToRow_(item));
    } else if (body.action === 'update') {
      var row = findRowById_(sheet, item.id);
      if (row === -1) throw new Error('Item not found: ' + item.id);
      sheet.getRange(row, 1, 1, HEADERS.length).setValues([itemToRow_(item)]);
    } else if (body.action === 'delete') {
      var delRow = findRowById_(sheet, item.id);
      if (delRow === -1) throw new Error('Item not found: ' + item.id);
      sheet.deleteRow(delRow);
    } else {
      throw new Error('Unknown action: ' + body.action);
    }

    return json_({ ok: true, items: listItems_() });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
