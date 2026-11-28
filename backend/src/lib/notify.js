'use strict';
// Email notifications over SMTP (nodemailer). Failures are logged and never break the API request.
//
// Configuration (plain env vars set by Terraform):
//   SMTP_HOST, SMTP_PORT (587 = STARTTLS, 465 = implicit TLS), SMTP_USER, MAIL_FROM, ADMIN_NOTIFICATION_EMAIL
// The SMTP password is a secret: it is read from SSM Parameter Store (SecureString) named by SMTP_PASSWORD_PARAM
// and cached for the life of the Lambda container. SMTP_PASSWORD can be used instead for local development only.
const nodemailer = require('nodemailer');
const { SSMClient, GetParameterCommand } = require('@aws-sdk/client-ssm');
const { T, get } = require('./db');

const BRAND = 'Tripora';
const ssm = new SSMClient({});

const subjectOf = (s) => String(s).replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) || BRAND;

const escapeHtml = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const logError = (fn, e) => console.error(JSON.stringify({ level: 'error', fn, message: e.message }));

let transporterPromise = null;

async function loadPassword() {
  if (process.env.SMTP_PASSWORD) return process.env.SMTP_PASSWORD;
  const name = process.env.SMTP_PASSWORD_PARAM;
  if (!name) return '';
  const res = await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
  return (res && res.Parameter && res.Parameter.Value) || '';
}

async function buildTransporter() {
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER || '';
  const pass = user ? await loadPassword() : '';
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,        // 465 = implicit TLS; 587 upgrades with STARTTLS
    requireTLS: port !== 465,    // never fall back to plain text
    auth: user ? { user, pass } : undefined,
    // Keep an unreachable mail server from stalling the API (Lambda timeouts are 15-20 s).
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  });
}

function getTransporter() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporterPromise) {
    // Do not cache a failure (for example a not-yet-set password) so the next invocation can retry.
    transporterPromise = buildTransporter().catch((e) => { transporterPromise = null; throw e; });
  }
  return transporterPromise;
}

function renderHtml(subject, message) {
  const body = escapeHtml(message).replace(/\n/g, '<br>');
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#0e7490;color:#ffffff;padding:18px 24px;font-size:20px;font-weight:bold">${BRAND}</td></tr>
<tr><td style="padding:24px"><h2 style="margin:0 0 12px;font-size:18px">${escapeHtml(subject)}</h2>
<p style="margin:0;font-size:15px;line-height:1.6">${body}</p></td></tr>
<tr><td style="padding:16px 24px;background:#f8fafc;color:#64748b;font-size:12px">This is an automated message from ${BRAND}. Please do not reply to this email.</td></tr>
</table></td></tr></table></body></html>`;
}

// Low-level send. Never throws; returns true when the SMTP server accepted the message.
async function sendMail(to, subject, message) {
  if (!to) return false;
  try {
    const transporter = await getTransporter();
    if (!transporter) return false; // SMTP not configured: email is simply off
    const subj = subjectOf(subject);
    await transporter.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to,
      subject: subj,
      text: `${message}\n\n- ${BRAND}`,
      html: renderHtml(subj, message),
    });
    return true;
  } catch (e) {
    logError('notify.sendMail', e);
    return false;
  }
}

// Email to a specific address (used for the welcome email, where we already have the address).
const notifyEmail = (to, subject, message) => sendMail(to, subject, message);

// Email to a customer, looked up by their account (Users table).
async function notifyUser(userId, subject, message) {
  try {
    const user = await get(T.users, { UserID: userId });
    return await sendMail(user && user.Email, subject, message);
  } catch (e) {
    logError('notify.user', e);
    return false;
  }
}

// Alert to the administrator mailbox (ADMIN_NOTIFICATION_EMAIL). Off when that variable is empty.
const notifyAdmin = (subject, message) => sendMail(process.env.ADMIN_NOTIFICATION_EMAIL, subject, message);

module.exports = { notifyUser, notifyAdmin, notifyEmail, subjectOf };
