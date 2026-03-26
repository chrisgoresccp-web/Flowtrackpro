var nodemailer = require('nodemailer');

var CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body, statusCode) {
  return {
    statusCode: statusCode || 200,
    headers: Object.assign({}, CORS_HEADERS, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  };
}

async function fetchDevices(scriptUrl) {
  var res = await fetch(scriptUrl + '?action=getAll');
  var data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.devices || [];
}

function getDaysUntilDue(nextTestDate) {
  if (!nextTestDate) return null;
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  var due = new Date(nextTestDate);
  due.setHours(0, 0, 0, 0);
  return Math.round((due - today) / 86400000);
}

function buildEmailHtml(groups) {
  var rows = '';
  var totalDevices = 0;
  var labels = Object.keys(groups);
  for (var i = 0; i < labels.length; i++) {
    var label = labels[i];
    var devices = groups[label];
    if (!devices.length) continue;
    totalDevices += devices.length;
    rows += '<tr><td colspan="6" style="background:#f4f3f0;padding:10px 14px;font-weight:600;font-size:14px;color:#1a1a1a;border-bottom:1px solid #ddd;">' + label + '</td></tr>';
    devices.forEach(function(d) {
      var days = getDaysUntilDue(d['Next Test Date']);
      var daysText = days < 0 ? Math.abs(days) + ' days overdue' : days === 0 ? 'Due today' : days + ' days remaining';
      var color = days < 0 ? '#a32d2d' : days <= 7 ? '#854f0b' : '#1a6b4a';
      rows += '<tr>' +
        '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;">' + (d['Customer Name'] || '\u2014') + '</td>' +
        '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;">' + (d['Address'] || '\u2014') + ', ' + (d['City'] || '') + ' ' + (d['State'] || '') + '</td>' +
        '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;">' + (d['Device Type'] || '\u2014') + '</td>' +
        '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;">' + (d['Serial Number'] || '\u2014') + '</td>' +
        '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;">' + (d['Next Test Date'] || '\u2014') + '</td>' +
        '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;color:' + color + ';font-weight:600;">' + daysText + '</td>' +
        '</tr>';
    });
  }
  if (totalDevices === 0) return null;
  var dateStr = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  return '<!DOCTYPE html><html><head><meta charset="utf-8"></head>' +
    '<body style="font-family:Arial,sans-serif;background:#f8f7f4;margin:0;padding:20px;">' +
    '<div style="max-width:700px;margin:0 auto;background:#fff;border-radius:8px;overflow:hidden;border:1px solid #ddd;">' +
    '<div style="background:#1a6b4a;padding:20px 24px;">' +
    '<h1 style="color:#fff;margin:0;font-size:20px;">FlowTrack Pro \u2014 Daily Notification Digest</h1>' +
    '<p style="color:#c8e6d8;margin:4px 0 0;font-size:13px;">' + dateStr + '</p></div>' +
    '<div style="padding:16px 24px;">' +
    '<p style="font-size:14px;color:#333;margin:0 0 16px;">The following backflow prevention devices require attention:</p>' +
    '<table style="width:100%;border-collapse:collapse;"><thead><tr style="background:#f4f3f0;">' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Customer</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Address</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Device</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Serial #</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Due Date</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Status</th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<div style="padding:16px 24px;background:#f8f7f4;font-size:12px;color:#888;border-top:1px solid #eee;">' +
    'Sent by FlowTrack Pro. Total devices flagged: ' + totalDevices + '.</div></div></body></html>';
}

async function sendEmail(gmailUser, gmailAppPassword, toEmail, subject, html) {
  var transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: gmailUser, pass: gmailAppPassword },
  });
  await transporter.sendMail({ from: gmailUser, to: toEmail.trim(), subject: subject, html: html });
}

exports.handler = async function(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers: CORS_HEADERS, body: 'Method Not Allowed' };

  var scriptUrl = process.env.SCRIPT_URL;
  var gmailUser = process.env.GMAIL_USER;
  var gmailAppPassword = process.env.GMAIL_APP_PASSWORD;
  var notificationEmail = process.env.NOTIFICATION_EMAIL;

  var missingVars = [];
  if (!scriptUrl) missingVars.push('SCRIPT_URL');
  if (!gmailUser) missingVars.push('GMAIL_USER');
  if (!gmailAppPassword) missingVars.push('GMAIL_APP_PASSWORD');
  if (missingVars.length > 0) return jsonResponse({ error: 'Missing environment variables: ' + missingVars.join(', ') }, 400);

  try {
    var body = {};
    try { body = JSON.parse(event.body || '{}'); } catch(_) {}

    var emails = body.emails || (notificationEmail ? [notificationEmail] : []);
    var settings = body.settings || {};

    var devices = await fetchDevices(scriptUrl);
    var windows = [];
    if (settings.notify_90_days === 'true') windows.push(90);
    if (settings.notify_60_days === 'true') windows.push(60);
    if (settings.notify_30_days !== 'false') windows.push(30);
    if (settings.notify_7_days !== 'false') windows.push(7);
    if (!windows.length) windows = [90, 60, 30, 7];
    windows.sort(function(a, b) { return b - a; });

    var groups = { 'Overdue': [] };
    windows.forEach(function(w) { groups['Due within ' + w + ' days'] = []; });
    devices.forEach(function(d) {
      var days = getDaysUntilDue(d['Next Test Date']);
      if (days === null) return;
      if (days < 0) { groups['Overdue'].push(d); return; }
      for (var i = 0; i < windows.length; i++) {
        if (days <= windows[i]) { groups['Due within ' + windows[i] + ' days'].push(d); return; }
      }
    });

    var html = buildEmailHtml(groups);
    if (!html) return jsonResponse({ success: true, message: 'No devices are currently due within your notification windows. No email sent.' });

    var subject = 'FlowTrack Pro \u2014 Backflow Testing Notifications (' + new Date().toLocaleDateString() + ')';
    var sentTo = [];
    for (var i = 0; i < emails.length; i++) {
      var email = (emails[i] || '').trim();
      if (!email) continue;
      await sendEmail(gmailUser, gmailAppPassword, email, subject, html);
      sentTo.push(email);
    }

    if (!sentTo.length) return jsonResponse({ success: true, message: 'No recipient emails configured.' });
    return jsonResponse({ success: true, message: 'Live notification sent to ' + sentTo.join(', '), deviceCount: devices.length });
  } catch(err) {
    return jsonResponse({ error: err.message }, 500);
  }
};
