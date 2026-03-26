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

async function fetchSettings(scriptUrl) {
  var res = await fetch(scriptUrl + '?action=getSettings');
  var data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.settings || {};
}

function getDaysUntilDue(nextTestDate) {
  if (!nextTestDate) return null;
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  var due = new Date(nextTestDate);
  due.setHours(0, 0, 0, 0);
  return Math.round((due - today) / 86400000);
}

function buildTestEmailHtml(devices) {
  if (!devices.length) return null;
  var rows = '';
  devices.forEach(function (d) {
    var days = getDaysUntilDue(d['Next Test Date']);
    var daysText = '\u2014';
    var color = '#666';
    if (days !== null) {
      if (days < 0) { daysText = Math.abs(days) + ' days overdue'; color = '#a32d2d'; }
      else if (days === 0) { daysText = 'Due today'; color = '#a32d2d'; }
      else if (days <= 30) { daysText = days + ' days'; color = '#854f0b'; }
      else { daysText = days + ' days'; color = '#1a6b4a'; }
    }
    rows += '<tr>' +
      '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;">' + (d['Customer Name'] || '\u2014') + '</td>' +
      '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;">' + (d['Address'] || '\u2014') + ', ' + (d['City'] || '') + ' ' + (d['State'] || '') + '</td>' +
      '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;">' + (d['Device Type'] || '\u2014') + '</td>' +
      '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;">' + (d['Serial Number'] || '\u2014') + '</td>' +
      '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;">' + (d['Next Test Date'] || '\u2014') + '</td>' +
      '<td style="padding:8px 14px;border-bottom:1px solid #eee;font-size:13px;color:' + color + ';font-weight:600;">' + daysText + '</td>' +
      '</tr>';
  });

  var dateStr = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  return '<!DOCTYPE html><html><head><meta charset="utf-8"></head>' +
    '<body style="font-family:Arial,sans-serif;background:#f8f7f4;margin:0;padding:20px;">' +
    '<div style="max-width:700px;margin:0 auto;background:#fff;border-radius:8px;overflow:hidden;border:1px solid #ddd;">' +
    '<div style="background:#1a6b4a;padding:20px 24px;">' +
    '<h1 style="color:#fff;margin:0;font-size:20px;">FlowTrack Pro \u2014 Test Notification</h1>' +
    '<p style="color:#c8e6d8;margin:4px 0 0;font-size:13px;">' + dateStr + '</p></div>' +
    '<div style="padding:16px 24px;">' +
    '<p style="font-size:14px;color:#333;margin:0 0 4px;"><strong>This is a test notification.</strong></p>' +
    '<p style="font-size:14px;color:#333;margin:0 0 16px;">All devices and their next test dates:</p>' +
    '<table style="width:100%;border-collapse:collapse;"><thead><tr style="background:#f4f3f0;">' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Customer</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Address</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Device</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Serial #</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Next Test Date</th>' +
    '<th style="padding:8px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#666;border-bottom:1px solid #ddd;">Status</th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<div style="padding:16px 24px;background:#f8f7f4;font-size:12px;color:#888;border-top:1px solid #eee;">' +
    'Test email from FlowTrack Pro. Total devices: ' + devices.length + '.</div></div></body></html>';
}

async function sendEmail(gmailUser, gmailAppPassword, toEmail, subject, html) {
  var transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: gmailUser, pass: gmailAppPassword },
  });
  await transporter.sendMail({ from: gmailUser, to: toEmail.trim(), subject: subject, html: html });
}

exports.handler = async function (event) {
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

  if (missingVars.length > 0) {
    return jsonResponse({ error: 'Missing environment variables: ' + missingVars.join(', ') }, 400);
  }

  try {
    var recipientEmails = [];
    try {
      var settings = await fetchSettings(scriptUrl);
      var emailsSetting = settings.notification_emails || '';
      if (emailsSetting) {
        recipientEmails = emailsSetting.split(',').map(function(e) { return e.trim(); }).filter(Boolean);
      }
    } catch(e) {
      console.log('Could not fetch settings, falling back to NOTIFICATION_EMAIL:', e.message);
    }

    if (!recipientEmails.length && notificationEmail) {
      recipientEmails = [notificationEmail.trim()];
    }

    if (!recipientEmails.length) {
      return jsonResponse({ error: 'No recipient emails configured.' }, 400);
    }

    console.log('Sending test notification to:', recipientEmails.join(', '));

    var devices = await fetchDevices(scriptUrl);
    var html = buildTestEmailHtml(devices);
    if (!html) return jsonResponse({ success: true, message: 'No devices found.' });

    var subject = 'FlowTrack Pro \u2014 Test Notification (' + new Date().toLocaleDateString() + ')';
    for (var i = 0; i < recipientEmails.length; i++) {
      await sendEmail(gmailUser, gmailAppPassword, recipientEmails[i], subject, html);
    }

    return jsonResponse({ success: true, message: 'Test email sent to ' + recipientEmails.join(', '), deviceCount: devices.length });
  } catch (err) {
    return jsonResponse({ error: err.message }, 500);
  }
};
