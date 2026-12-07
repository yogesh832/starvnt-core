import nodemailer from "nodemailer";
import { Resend } from "resend";
import { config } from "../config.js";

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function resolveActionLink(actionUrl, surface = "CUSTOMER") {
  if (!actionUrl) return "";
  const raw = String(actionUrl).trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  const base =
    surface === "VENDOR"
      ? config.vendorWebUrl || "https://partner.starvnt.com"
      : config.customerWebUrl || "https://app.starvnt.com";
  return `${String(base).replace(/\/$/, "")}${raw.startsWith("/") ? raw : `/${raw}`}`;
}

export function buildNotificationEmail({ title, body, actionUrl = "", surface = "CUSTOMER" }) {
  const safeTitle = String(title || "STARVNT Update").trim();
  const safeBody = String(body || "").trim();
  const link = resolveActionLink(actionUrl, surface);
  const year = new Date().getFullYear();

  const textParts = [safeTitle];
  if (safeBody) textParts.push("", safeBody);
  if (link) textParts.push("", `View details: ${link}`);
  const text = textParts.join("\n");

  const html = `
    <div style="background:#f6f7fb;padding:32px 0;font-family:Arial,sans-serif;">
      <div style="max-width:540px;margin:auto;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 8px 24px rgba(15,23,42,0.08);">
        <div style="background:#0f172a;color:#ffffff;padding:18px 24px;">
          <h2 style="margin:0;font-size:18px;">STARVNT</h2>
          <p style="margin:4px 0 0;font-size:13px;opacity:0.85;">${surface === "VENDOR" ? "Partner Workspace" : "Event Updates"}</p>
        </div>
        <div style="padding:24px;color:#111827;">
          <h3 style="margin:0 0 12px;font-size:17px;">${escapeHtml(safeTitle)}</h3>
          ${safeBody ? `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#374151;">${escapeHtml(safeBody)}</p>` : ""}
          ${link ? `<a href="${escapeHtml(link)}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:8px;font-size:14px;font-weight:600;">Open in STARVNT</a>` : ""}
        </div>
        <div style="background:#f9fafb;padding:14px 24px;text-align:center;font-size:12px;color:#6b7280;">
          © ${year} StarVnt Entertainment
        </div>
      </div>
    </div>
  `;

  return { subject: safeTitle, text, html };
}

export async function sendViaResend({ to, subject, text, html, fromName = "StarVnt Entertainment" }) {
  if (!config.resendApiKey || !config.resendSenderEmail) {
    return false;
  }

  const resend = new Resend(config.resendApiKey);
  const { data, error } = await resend.emails.send({
    from: `${fromName} <${config.resendSenderEmail}>`,
    to: [to],
    subject,
    text,
    html,
  });

  if (error) {
    const err = new Error(error.message || "Resend email failed");
    err.provider = "resend";
    throw err;
  }

  if (!data?.id) {
    throw Object.assign(new Error("Email provider did not acknowledge the message."), {
      provider: "resend",
    });
  }
  return {
    provider: "resend",
    status: "accepted",
    messageId: data.id,
    inboxConfirmed: false,
  };
}

export async function sendViaSmtp({ to, subject, text, html, fromName = "STARVNT" }) {
  if (
    !config.emailServerHost ||
    !config.emailServerUser ||
    !config.emailServerPassword ||
    !config.emailFrom
  ) {
    return false;
  }

  const transporter = nodemailer.createTransport({
    host: config.emailServerHost,
    port: config.emailServerPort,
    secure: config.emailServerPort === 465,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
    auth: {
      user: config.emailServerUser,
      pass: config.emailServerPassword,
    },
  });

  const result = await transporter.sendMail({
    from: `${fromName} <${config.emailFrom}>`,
    to,
    subject,
    text,
    html,
  });

  const address = (value) =>
    normalizeEmail(typeof value === "string" ? value : value?.address);
  const accepted = (result.accepted || []).some(
    (value) => address(value) === normalizeEmail(to),
  );
  const rejected = [...(result.rejected || []), ...(result.pending || [])].some(
    (value) => address(value) === normalizeEmail(to),
  );
  if (!accepted || rejected) {
    throw Object.assign(new Error("SMTP_RECIPIENT_NOT_ACCEPTED"), {
      code: "EENVELOPE",
    });
  }
  return {
    provider: "smtp",
    status: "accepted",
    messageId: result.messageId || null,
    inboxConfirmed: false,
  };
}

export async function sendEmail({ to, subject, text, html, fromName }) {
  const normalized = normalizeEmail(to);
  if (!normalized || !normalized.includes("@")) {
    return { sent: false, skipped: true, reason: "INVALID_EMAIL_RECIPIENT" };
  }
  if (!config.resendApiKey && !config.emailServerHost) {
    return { sent: false, skipped: true, reason: "EMAIL_PROVIDER_NOT_CONFIGURED" };
  }
  const sentWithResend = await sendViaResend({
    to: normalized,
    subject,
    text,
    html,
    fromName,
  });
  if (sentWithResend) return { sent: true, ...sentWithResend };
  const sentWithSmtp = await sendViaSmtp({
    to: normalized,
    subject,
    text,
    html,
    fromName,
  });
  if (sentWithSmtp) return { sent: true, ...sentWithSmtp };
  return { sent: false, skipped: true, reason: "EMAIL_PROVIDER_NOT_CONFIGURED" };
}

export async function sendSms({ to, flowId = "", variables = {} }) {
  const digits = String(to || "").replace(/\D/g, "");
  const resolvedFlow = flowId || process.env.MSG91_NOTIFICATION_FLOW_ID || "";
  if (!digits || digits.length < 10) {
    return { sent: false, skipped: true, reason: "INVALID_PHONE_RECIPIENT" };
  }
  if (!config.msg91AuthKey || !resolvedFlow) {
    return { sent: false, skipped: true, reason: "SMS_PROVIDER_OR_TEMPLATE_NOT_CONFIGURED" };
  }
  const mobile = digits.length === 10 ? `91${digits}` : digits;
  const response = await fetch("https://control.msg91.com/api/v5/flow/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      authkey: config.msg91AuthKey,
    },
    body: JSON.stringify({
      template_id: resolvedFlow,
      sender: config.msg91SenderId || undefined,
      short_url: "0",
      recipients: [{ mobiles: mobile, ...variables }],
    }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.type === "error") {
    throw new Error(data.message || `MSG91_FLOW_HTTP_${response.status}`);
  }
  return {
    sent: true,
    provider: "msg91",
    status: "accepted",
    messageId: data.request_id || data.message || null,
  };
}

export async function sendWhatsApp({ to, templateName = "", body = "", variables = {} }) {
  const digits = String(to || "").replace(/\D/g, "");
  const apiUrl = process.env.WHATSAPP_API_URL || "";
  const apiToken = process.env.WHATSAPP_API_TOKEN || "";
  if (!digits || digits.length < 10) {
    return { sent: false, skipped: true, reason: "INVALID_PHONE_RECIPIENT" };
  }
  if (!apiUrl || !apiToken) {
    return { sent: false, skipped: true, reason: "WHATSAPP_PROVIDER_NOT_CONFIGURED" };
  }
  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiToken}`,
    },
    body: JSON.stringify({
      to: digits.length === 10 ? `91${digits}` : digits,
      templateName,
      body,
      variables,
    }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `WHATSAPP_HTTP_${response.status}`);
  }
  return {
    sent: true,
    provider: "whatsapp",
    status: "accepted",
    messageId: data.id || data.messageId || null,
  };
}

export async function dispatchChannel({
  channel,
  recipient,
  title,
  body,
  actionUrl = "",
  surface = "CUSTOMER",
  template = null,
  variables = {},
}) {
  if (channel === "EMAIL") {
    const mail = buildNotificationEmail({ title, body, actionUrl, surface });
    return sendEmail({ to: recipient, ...mail });
  }
  if (channel === "SMS") {
    return sendSms({
      to: recipient,
      flowId: template?.dltTemplateId || "",
      variables: { ...variables, title, body },
    });
  }
  if (channel === "WHATSAPP") {
    return sendWhatsApp({
      to: recipient,
      templateName: template?.name || "",
      body: body || title,
      variables,
    });
  }
  return { sent: false, skipped: true, reason: "UNSUPPORTED_CHANNEL" };
}
