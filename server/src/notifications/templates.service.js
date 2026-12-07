import mongoose from "mongoose";
import { externalConn } from "../db/index.js";

const templateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    channel: {
      type: String,
      enum: ["IN_APP", "PUSH", "EMAIL", "SMS", "WHATSAPP"],
      default: "IN_APP",
    },
    language: { type: String, default: "en" },
    category: {
      type: String,
      enum: ["TRANSACTIONAL", "PERSONALIZATION", "MARKETING"],
      default: "TRANSACTIONAL",
    },
    titleTemplate: { type: String, required: true },
    bodyTemplate: { type: String, default: "" },
    variables: [String],
    dltTemplateId: { type: String, default: "" },
    senderId: { type: String, default: "" },
    version: { type: Number, default: 1 },
    active: { type: Boolean, default: true },
    approvalStatus: {
      type: String,
      enum: ["APPROVED", "PENDING", "REJECTED"],
      default: "APPROVED",
    },
  },
  { timestamps: true, collection: "notification_templates" },
);

templateSchema.index({ name: 1, channel: 1, language: 1 }, { unique: true });

export const NotificationTemplate = externalConn.model(
  "NotificationTemplate",
  templateSchema,
);

export const DEFAULT_TEMPLATES = {
  welcome_customer: {
    name: "welcome_customer",
    channel: "IN_APP",
    language: "en",
    category: "TRANSACTIONAL",
    titleTemplate: "Welcome to STARVNT{{name_suffix}}",
    bodyTemplate:
      "You're signed in. Event updates, quotes, bookings, and messages will arrive here.",
    variables: ["name_suffix"],
    version: 1,
    active: true,
    approvalStatus: "APPROVED",
  },
  welcome_vendor: {
    name: "welcome_vendor",
    channel: "IN_APP",
    language: "en",
    category: "TRANSACTIONAL",
    titleTemplate: "Welcome back to STARVNT Partner{{name_suffix}}",
    bodyTemplate:
      "You're signed in. New enquiries, quotes, bookings, and payment alerts will arrive here.",
    variables: ["name_suffix"],
    version: 1,
    active: true,
    approvalStatus: "APPROVED",
  },
  quote_received: {
    name: "quote_received",
    channel: "IN_APP",
    language: "en",
    category: "TRANSACTIONAL",
    titleTemplate: "New quote received for {{event_title}}",
    bodyTemplate:
      "{{vendor_name}} sent a formal quotation. Review the details and compare before selecting.",
    variables: ["event_title", "vendor_name"],
    version: 1,
    active: true,
    approvalStatus: "APPROVED",
  },
  booking_confirmed: {
    name: "booking_confirmed",
    channel: "IN_APP",
    language: "en",
    category: "TRANSACTIONAL",
    titleTemplate: "Booking {{booking_ref}} confirmed",
    bodyTemplate:
      "Your STARVNT booking{{event_suffix}} is confirmed. Open your event to view the schedule and details.",
    variables: ["booking_ref", "event_suffix"],
    version: 1,
    active: true,
    approvalStatus: "APPROVED",
  },
  booking_cancelled: {
    name: "booking_cancelled",
    channel: "IN_APP",
    language: "en",
    category: "TRANSACTIONAL",
    titleTemplate: "Booking {{booking_ref}} cancelled",
    bodyTemplate:
      "This booking has been cancelled. Open your event bookings to review refund or replacement options.",
    variables: ["booking_ref"],
    version: 1,
    active: true,
    approvalStatus: "APPROVED",
  },
  payment_success: {
    name: "payment_success",
    channel: "IN_APP",
    language: "en",
    category: "TRANSACTIONAL",
    titleTemplate: "Payment confirmed{{amount_suffix}}",
    bodyTemplate:
      "Your payment{{booking_suffix}} is verified. Your receipt and booking details are ready.",
    variables: ["amount_suffix", "booking_suffix"],
    version: 1,
    active: true,
    approvalStatus: "APPROVED",
  },
  payment_failed: {
    name: "payment_failed",
    channel: "IN_APP",
    language: "en",
    category: "TRANSACTIONAL",
    titleTemplate: "Payment needs attention{{booking_suffix}}",
    bodyTemplate:
      "Your payment could not be completed. Review your booking to retry payment.",
    variables: ["booking_suffix"],
    version: 1,
    active: true,
    approvalStatus: "APPROVED",
  },
  refund_completed: {
    name: "refund_completed",
    channel: "IN_APP",
    language: "en",
    category: "TRANSACTIONAL",
    titleTemplate: "Refund processed{{amount_suffix}}",
    bodyTemplate:
      "Your refund{{booking_suffix}} has been processed. Check your booking payments for the reference.",
    variables: ["amount_suffix", "booking_suffix"],
    version: 1,
    active: true,
    approvalStatus: "APPROVED",
  },
  vendor_approved: {
    name: "vendor_approved",
    channel: "IN_APP",
    language: "en",
    category: "TRANSACTIONAL",
    titleTemplate: "Your STARVNT Partner profile is verified",
    bodyTemplate:
      "You're approved to receive leads and submit quotes on STARVNT.",
    variables: [],
    version: 1,
    active: true,
    approvalStatus: "APPROVED",
  },
};

export function interpolate(template = "", variables = {}) {
  return String(template || "").replace(
    /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
    (_, key) =>
      variables[key] !== undefined && variables[key] !== null
        ? String(variables[key])
        : "",
  );
}

export async function resolveTemplate(
  templateId,
  { channel = "IN_APP", language = "en", lookup = null } = {},
) {
  if (!templateId) return null;
  if (typeof lookup === "function") {
    const found = await lookup(templateId, { channel, language });
    if (found && found.active !== false && found.approvalStatus !== "REJECTED") {
      return found;
    }
  } else if (externalConn?.readyState === 1) {
    const dbTemplate = await NotificationTemplate.findOne({
      name: String(templateId),
      channel: { $in: [channel, "IN_APP"] },
      language: { $in: [language, "en"] },
      active: true,
      approvalStatus: "APPROVED",
    })
      .sort({ channel: channel === "IN_APP" ? 1 : -1, version: -1 })
      .lean();
    if (dbTemplate) return dbTemplate;
  }
  const builtIn = DEFAULT_TEMPLATES[String(templateId)];
  return builtIn && builtIn.active !== false ? builtIn : null;
}

export async function renderNotificationTemplate({
  templateId = null,
  variables = {},
  channel = "IN_APP",
  language = "en",
  fallbackTitle = "",
  fallbackBody = "",
  lookup = null,
} = {}) {
  const template = await resolveTemplate(templateId, {
    channel,
    language,
    lookup,
  });
  if (!template) {
    return {
      template: null,
      title: String(fallbackTitle || ""),
      body: String(fallbackBody || ""),
    };
  }
  const title = interpolate(template.titleTemplate, variables).trim();
  const body = interpolate(template.bodyTemplate, variables).trim();
  return {
    template,
    title: title || String(fallbackTitle || ""),
    body: body || String(fallbackBody || ""),
  };
}
