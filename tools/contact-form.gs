/** @OnlyCurrentDoc */
/**
 * Contact form for Peggy Daly's website (free, runs in your own Google account).
 *
 * What it does: the website's Contact form sends each message here. This script
 *   1. saves it as a row in an "Enquiries" tab of the paintings sheet, and
 *   2. emails it to Peggy, with "Reply" going straight to the visitor.
 * Once a month it deletes enquiries older than 12 months (as the privacy notice promises).
 *
 * Setup (once, about 10 minutes): see "Contact form" in README.md.
 * Never publish the Enquiries tab: only the "Website" tab is published.
 */

// ---- Settings ---------------------------------------------------------------
const SEND_TO = "peggydalyartist@gmail.com";   // where enquiries are emailed
const SHEET_TAB = "Enquiries";                // created automatically
const KEEP_MONTHS = 12;                       // delete enquiries older than this
const MAX_PER_HOUR = 20;                      // spam brake: stop emailing past this
// -----------------------------------------------------------------------------

// Opening the web app link in a browser shows this, so you can check it's live.
function doGet() {
  return ContentService.createTextOutput("Peggy Daly contact form is running.");
}

function doPost(e) {
  const p = (e && e.parameter) || {};

  // Spam trap: real people never fill in the hidden "bot-field".
  if (p["bot-field"]) return reply_(true);

  const name = clean_(p.name, 100);
  const email = clean_(p.email, 200);
  const subject = clean_(p.subject, 200) || "Website enquiry";
  const message = clean_(p.message, 5000);
  if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return reply_(false, "Please fill in your name, a valid email and a message.");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    tab_().appendRow([new Date(), name, email, subject, message]);
  } finally {
    lock.releaseLock();
  }

  // Spam brake: if a flood arrives, keep saving to the sheet but stop emailing.
  const cache = CacheService.getScriptCache();
  const count = Number(cache.get("sent") || 0) + 1;
  cache.put("sent", String(count), 3600);
  if (count <= MAX_PER_HOUR) {
    MailApp.sendEmail({
      to: SEND_TO,
      replyTo: email,
      subject: "Website: " + subject,
      body:
        "New message from the website contact form.\n\n" +
        "Name: " + name + "\nEmail: " + email + "\nSubject: " + subject + "\n\n" +
        message + "\n\n" +
        "Press Reply to answer " + name + " directly.",
    });
  }
  return reply_(true);
}

// Deletes enquiries older than KEEP_MONTHS. Runs monthly once setUp() has been run.
function deleteOldEnquiries() {
  const sheet = tab_();
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - KEEP_MONTHS);
  const rows = sheet.getDataRange().getValues();
  for (let r = rows.length - 1; r >= 1; r--) {
    if (rows[r][0] instanceof Date && rows[r][0] < cutoff) sheet.deleteRow(r + 1);
  }
}

// Run this once by hand (select setUp, press Run) to create the tab and the monthly clean-up,
// and to give the script permission to use the sheet and send email.
function setUp() {
  tab_();
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === "deleteOldEnquiries")
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("deleteOldEnquiries").timeBased().onMonthDay(1).atHour(3).create();
  MailApp.sendEmail(SEND_TO, "Website contact form is set up",
    "This is a test from the website's contact form script. Enquiries will arrive like this.");
}

function tab_() {
  const ss = SpreadsheetApp.getActive();
  let sheet = ss.getSheetByName(SHEET_TAB);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_TAB);
    sheet.appendRow(["Received", "Name", "Email", "Subject", "Message"]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function clean_(value, max) {
  // Strip a leading = + - @ so a message can never act as a spreadsheet formula.
  return String(value || "").trim().slice(0, max).replace(/^[=+\-@]+/, "");
}

function reply_(ok, error) {
  return ContentService.createTextOutput(JSON.stringify(ok ? { ok: true } : { ok: false, error }))
    .setMimeType(ContentService.MimeType.JSON);
}
