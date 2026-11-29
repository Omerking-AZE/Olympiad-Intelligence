/**
 * Google Apps Script email relay for Olympiad Intelligence.
 *
 * Deploy as a Web App:
 *   Execute as: Me (the account that owns this script)
 *   Who has access: Anyone
 *
 * Before deploying, set the Script Property OI_WEBHOOK_SECRET to the same
 * long random value stored in Render as OI_GMAIL_SCRIPT_SECRET.
 * The Gmail account that deploys this script is the sender of the messages.
 */

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents;
    if (!raw || raw.length > 60000) {
      return jsonOutput({ ok: false, error: "Invalid request." });
    }

    const payload = JSON.parse(raw);
    const expectedSecret =
      PropertiesService.getScriptProperties().getProperty("OI_WEBHOOK_SECRET") || "";

    if (!constantTimeEquals(String(payload.secret || ""), expectedSecret)) {
      return jsonOutput({ ok: false, error: "Unauthorized request." });
    }

    const recipient = String(payload.to || "").trim();
    const subject = String(payload.subject || "").trim();
    const body = String(payload.text || "");
    const htmlBody = String(payload.html || "");

    if (
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient) ||
      !subject ||
      subject.length > 200 ||
      !body ||
      body.length > 12000 ||
      !htmlBody ||
      htmlBody.length > 40000
    ) {
      return jsonOutput({ ok: false, error: "Invalid email payload." });
    }

    if (MailApp.getRemainingDailyQuota() < 1) {
      return jsonOutput({
        ok: false,
        error: "Daily Gmail sending quota exhausted. Try again tomorrow."
      });
    }

    MailApp.sendEmail({
      to: recipient,
      subject: subject,
      body: body,
      htmlBody: htmlBody,
      name: "Olympiad Intelligence"
    });

    return jsonOutput({ ok: true });
  } catch (error) {
    console.error(
      "Account email delivery failed:",
      error && error.message ? error.message : "Unknown error"
    );
    return jsonOutput({
      ok: false,
      error: "Email delivery failed. Check Apps Script executions."
    });
  }
}

function constantTimeEquals(candidate, expected) {
  if (
    typeof candidate !== "string" ||
    typeof expected !== "string" ||
    !expected ||
    candidate.length !== expected.length
  ) {
    return false;
  }

  let difference = 0;
  for (let i = 0; i < candidate.length; i += 1) {
    difference |= candidate.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return difference === 0;
}

function jsonOutput(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
