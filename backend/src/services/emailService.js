import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let cachedTransporter = null;

function getSmtpTransporter() {
  if (!env.smtp.host || !env.smtp.user || !env.smtp.pass) {
    return null;
  }
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass,
      },
    });
  }
  return cachedTransporter;
}

export function isEmailConfigured() {
  return Boolean(env.sendgridApiKey || (env.smtp.host && env.smtp.user && env.smtp.pass));
}

/**
 * Sends a notification email via SendGrid API or SMTP (Nodemailer).
 * When neither provider is configured, returns an explicit 'logged_no_smtp' status
 * so alerts remain recorded in-app without falsely claiming external email delivery.
 */
export async function sendAlertEmail({ to, subject, text, html }) {
  if (!to) {
    return { status: 'failed', detail: 'Recipient email address missing' };
  }

  if (env.sendgridApiKey) {
    try {
      const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.sendgridApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: to }] }],
          from: { email: env.smtp.from.replace(/.*<([^>]+)>.*/, '$1') || 'alerts@visaguard.app', name: 'VisaGuard Alerts' },
          subject,
          content: [
            { type: 'text/plain', value: text },
            ...(html ? [{ type: 'text/html', value: html }] : []),
          ],
        }),
      });
      if (!response.ok) {
        const bodyText = await response.text();
        return { status: 'failed', detail: `SendGrid ${response.status}: ${bodyText.slice(0, 180)}` };
      }
      return { status: 'sent', detail: 'Delivered via SendGrid API' };
    } catch (err) {
      return { status: 'failed', detail: `SendGrid error: ${err.message}` };
    }
  }

  const transporter = getSmtpTransporter();
  if (!transporter) {
    return {
      status: 'logged_no_smtp',
      detail: 'Recorded in-app notification center (SMTP / SendGrid not configured in environment)',
    };
  }

  try {
    const info = await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject,
      text,
      html,
    });
    return { status: 'sent', detail: `Delivered via SMTP (${info.messageId})` };
  } catch (err) {
    return { status: 'failed', detail: `SMTP error: ${err.message}` };
  }
}
