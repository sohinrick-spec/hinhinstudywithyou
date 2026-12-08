/**
 * HinHin Study With You — universal end-of-lesson reply service.
 *
 * The spreadsheet is created in the deploying Google account on the first
 * call to initializeBackend(). The script stores only its ID in Script
 * Properties and appends student replies to the "Replies" sheet.
 */
const CONFIG = {
  SPREADSHEET_PROPERTY: "LESSON_REPLIES_SPREADSHEET_ID",
  SPREADSHEET_NAME: "HinHin Study With You - Lesson Replies",
  SHEET_NAME: "Replies",
  HEADERS: [
    "Submitted at",
    "Lesson date",
    "Subject",
    "Lesson",
    "Google login name",
    "Learning reflection",
    "Confidence (1-5)",
    "Open question",
    "Next step"
  ],
  MAX_BODY_LENGTH: 12000
};

function doGet() {
  return json_({
    success: true,
    service: "HinHin lesson replies",
    ready: Boolean(getSpreadsheetId_())
  });
}

function doPost(event) {
  const isIframeForm = Boolean(event && event.parameter && event.parameter.nonce);
  const nonce = text_(event && event.parameter && event.parameter.nonce, 80);
  try {
    const raw = event && event.parameter && event.parameter.payload
      ? event.parameter.payload
      : event && event.postData && event.postData.contents;
    if (!raw || raw.length > CONFIG.MAX_BODY_LENGTH) {
      throw new Error("Invalid or oversized request.");
    }

    const reply = JSON.parse(raw);
    const clean = validateReply_(reply);
    const sheet = getRepliesSheet_();

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      sheet.appendRow([
        new Date(),
        clean.lessonDate,
        safeCell_(clean.subject),
        safeCell_(clean.lessonTitle),
        safeCell_(clean.studentName),
        safeCell_(clean.learned),
        clean.confidence,
        safeCell_(clean.question),
        safeCell_(clean.nextStep)
      ]);
    } finally {
      lock.releaseLock();
    }

    if (isIframeForm) {
      return replyPage_({ success: true, nonce: nonce });
    }
    return json_({ result: "success", success: true });
  } catch (error) {
    const errMsg = error && error.message ? error.message : "Could not save the reply.";
    if (isIframeForm) {
      return replyPage_({ success: false, nonce: nonce, message: errMsg });
    }
    return json_({ result: "error", success: false, message: errMsg });
  }
}

function replyPage_(result) {
  const message = JSON.stringify(result).replace(/</g, "\\u003c");
  return HtmlService.createHtmlOutput(
    "<!doctype html><meta charset=\"utf-8\"><script>(function(){var w=window.parent;for(var i=0;i<6&&w&&w!==window;i++){try{w.postMessage(" +
      message + ", '*');}catch(_){}if(w===w.parent)break;w=w.parent;}})();</script><p>Reply processed.</p>"
  ).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Run once from the Apps Script editor to create the private spreadsheet.
 * The spreadsheet remains private in the deploying account's Drive.
 */
function initializeBackend() {
  const spreadsheet = getOrCreateSpreadsheet_();
  Logger.log("Lesson replies spreadsheet: " + spreadsheet.getUrl());
  return spreadsheet.getUrl();
}

function getRepliesSheet_() {
  const spreadsheet = getOrCreateSpreadsheet_();
  let sheet = spreadsheet.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) sheet = spreadsheet.insertSheet(CONFIG.SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, CONFIG.HEADERS.length).setValues([CONFIG.HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, CONFIG.HEADERS.length)
      .setFontWeight("bold")
      .setBackground("#dbeafe");
    sheet.autoResizeColumns(1, CONFIG.HEADERS.length);
  }
  return sheet;
}

function getOrCreateSpreadsheet_() {
  const properties = PropertiesService.getScriptProperties();
  const existingId = properties.getProperty(CONFIG.SPREADSHEET_PROPERTY);
  if (existingId) {
    try {
      return SpreadsheetApp.openById(existingId);
    } catch (error) {
      properties.deleteProperty(CONFIG.SPREADSHEET_PROPERTY);
    }
  }

  const spreadsheet = SpreadsheetApp.create(CONFIG.SPREADSHEET_NAME);
  spreadsheet.setSpreadsheetTimeZone("Asia/Hong_Kong");
  properties.setProperty(CONFIG.SPREADSHEET_PROPERTY, spreadsheet.getId());
  let sheet = spreadsheet.getSheets()[0];
  sheet.setName(CONFIG.SHEET_NAME);
  sheet.getRange(1, 1, 1, CONFIG.HEADERS.length).setValues([CONFIG.HEADERS]);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, CONFIG.HEADERS.length)
    .setFontWeight("bold")
    .setBackground("#dbeafe");
  sheet.autoResizeColumns(1, CONFIG.HEADERS.length);
  return spreadsheet;
}

function getSpreadsheetId_() {
  return PropertiesService.getScriptProperties()
    .getProperty(CONFIG.SPREADSHEET_PROPERTY);
}

function validateReply_(reply) {
  if (!reply || typeof reply !== "object") throw new Error("Reply is missing.");
  const clean = {
    lessonDate: text_(reply.lessonDate, 10),
    subject: text_(reply.subject, 80),
    lessonTitle: text_(reply.lessonTitle, 160),
    studentName: text_(reply.studentName, 120),
    learned: text_(reply.learned, 2000),
    confidence: Number(reply.confidence),
    question: text_(reply.question, 1200),
    nextStep: text_(reply.nextStep, 1200)
  };

  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean.lessonDate)) {
    throw new Error("Please provide a valid lesson date.");
  }
  if (!clean.lessonTitle || !clean.studentName || !clean.learned) {
    throw new Error("Name, lesson title, and learning reflection are required.");
  }
  if (!Number.isInteger(clean.confidence) || clean.confidence < 1 || clean.confidence > 5) {
    throw new Error("Confidence must be between 1 and 5.");
  }
  return clean;
}

function text_(value, maxLength) {
  return String(value == null ? "" : value).trim().slice(0, maxLength);
}

// Keep student-entered text as literal text instead of a Sheets formula.
function safeCell_(value) {
  const text = String(value == null ? "" : value);
  return /^[=+@\-]/.test(text) ? "'" + text : text;
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
