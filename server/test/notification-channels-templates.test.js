import test from "node:test";
import assert from "node:assert/strict";
import {
  interpolate,
  renderNotificationTemplate,
  resolveTemplate,
} from "../src/notifications/templates.service.js";
import {
  buildNotificationEmail,
  dispatchChannel,
} from "../src/notifications/channels.service.js";

test("interpolate replaces placeholders safely and drops missing keys", () => {
  assert.equal(
    interpolate("Welcome to STARVNT{{name_suffix}}", { name_suffix: ", Aarav" }),
    "Welcome to STARVNT, Aarav",
  );
  assert.equal(
    interpolate("Welcome to STARVNT{{name_suffix}}", {}),
    "Welcome to STARVNT",
  );
});

test("renderNotificationTemplate resolves built-in templates and prefers active DB overrides", async () => {
  const builtIn = await renderNotificationTemplate({
    templateId: "booking_confirmed",
    variables: { booking_ref: "SV-1024", event_suffix: " for Sangeet" },
  });
  assert.equal(builtIn.title, "Booking SV-1024 confirmed");
  assert.match(builtIn.body, /for Sangeet is confirmed/);

  const overridden = await renderNotificationTemplate({
    templateId: "booking_confirmed",
    variables: { booking_ref: "SV-2048" },
    lookup: async () => ({
      name: "booking_confirmed",
      channel: "EMAIL",
      language: "en",
      titleTemplate: "Confirmed: {{booking_ref}}",
      bodyTemplate: "See you at the event.",
      active: true,
      approvalStatus: "APPROVED",
    }),
  });
  assert.equal(overridden.title, "Confirmed: SV-2048");
  assert.equal(overridden.body, "See you at the event.");

  const inactiveFallsBack = await resolveTemplate("booking_confirmed", {
    lookup: async () => ({
      name: "booking_confirmed",
      active: false,
      approvalStatus: "APPROVED",
    }),
  });
  assert.equal(inactiveFallsBack.name, "booking_confirmed");
  assert.equal(inactiveFallsBack.active, true);
});

test("buildNotificationEmail escapes HTML and resolves portal links", () => {
  const mail = buildNotificationEmail({
    title: "Quote <New> & Ready",
    body: 'Vendor "A&B" sent a quote.',
    actionUrl: "/customer/events/evt1/quotes",
    surface: "CUSTOMER",
  });
  assert.equal(mail.subject, "Quote <New> & Ready");
  assert.match(mail.text, /https:\/\/app\.starvnt\.com\/customer\/events\/evt1\/quotes/);
  assert.match(mail.html, /&lt;New&gt; &amp; Ready/);
  assert.match(mail.html, /&quot;A&amp;B&quot;/);

  const vendorMail = buildNotificationEmail({
    title: "New Lead",
    body: "Check your dashboard.",
    actionUrl: "/vendor/dashboard",
    surface: "VENDOR",
  });
  assert.match(vendorMail.text, /https:\/\/partner\.starvnt\.com\/vendor\/dashboard/);
});

test("dispatchChannel skips unconfigured SMS/WhatsApp/invalid Email gracefully", async () => {
  const invalidEmail = await dispatchChannel({
    channel: "EMAIL",
    recipient: "not-an-email",
    title: "Test",
    body: "Body",
  });
  assert.equal(invalidEmail.sent, false);
  assert.equal(invalidEmail.skipped, true);

  const smsSkipped = await dispatchChannel({
    channel: "SMS",
    recipient: "9876543210",
    title: "Test",
    body: "Body",
  });
  assert.equal(smsSkipped.sent, false);
  assert.equal(smsSkipped.skipped, true);

  const waSkipped = await dispatchChannel({
    channel: "WHATSAPP",
    recipient: "9876543210",
    title: "Test",
    body: "Body",
  });
  assert.equal(waSkipped.sent, false);
  assert.equal(waSkipped.skipped, true);
});
