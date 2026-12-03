import { VendorCategoryPicker } from "../VendorCategoryPicker";
import React, { useState } from "react";
import { Alert, Image, Linking, View } from "react-native";
import { quotePricing } from "../vendorCommerce";
import { vendorCollections, vendorPipeline } from "../dashboardData";
import { VendorMessageField } from "../VendorMessageField";
import { VendorPortfolio } from "./VendorPortfolio";
import {
  VendorAnalytics,
  VendorPayments,
  VendorReviews,
} from "./VendorInsights";
import { external } from "../api/runtime";
import { pickUpload, pickPrivateDocument } from "../api/upload";
import { openPrivateMedia } from '../privateMedia';
import type { Data } from "../api/client";
import { FinancialSummary } from "./Customer";
import {
  Button,
  Card,
  Choice,
  confirm,
  date,
  Empty,
  ErrorNotice,
  Field,
  human,
  id,
  MenuRow,
  MultiChoice,
  money,
  Page,
  Pill,
  Stats,
  Txt,
  useAction,
  useResource,
} from "../ui";

export const vendorModules = [
  [
    "enquiries",
    "Enquiries",
    "/vendor/opportunities",
    "opportunities",
    "chatbox-ellipses-outline",
  ],
  [
    "quotes",
    "Quotes",
    vendorCollections.quotes.path,
    "quotes",
    "document-text-outline",
  ],
  ["bookings", "Bookings", "/vendor/bookings", "bookings", "calendar-outline"],
  ["services", "Services", "/vendor/services", "services", "grid-outline"],
  [
    "availability",
    "Availability",
    "/vendor/availability/blockouts",
    "blockouts",
    "time-outline",
  ],
  ["portfolio", "Portfolio", "/vendor/portfolio", "items", "images-outline"],
  ["payments", "Payments", "/vendor/financial-truth", "", "wallet-outline"],
  ["reviews", "Reviews", "/vendor/reviews", "reviews", "star-outline"],
  ["analytics", "Analytics", "/vendor/badge-counts", "", "bar-chart-outline"],
  [
    "documents",
    "Documents & KYC",
    "/vendor/documents",
    "documents",
    "folder-outline",
  ],
];
export { VendorHome } from "./Dashboards";
export function VendorWork({ navigation }: any) {
  return (
    <Page
      title="More from your Business OS"
      subtitle="Bookings, finance, your business setup and growth."
    >
      <MenuRow title="Messages & updates" icon="chatbubbles-outline" onPress={() => navigation.navigate('Updates')} />
      <MenuRow title="My account & settings" icon="person-outline" onPress={() => navigation.navigate('Me')} />
      <MenuRow title="Business readiness" icon="checkmark-circle-outline" onPress={() => navigation.navigate('VendorReadiness')} />
      {[
        ["origins", "Operating locations"],
        ["resources", "Team & resources"],
        ["capacity", "Capabilities & capacity"],
        ["coverage", "Service coverage"],
        ["hours", "Working hours"],
        ["travel", "Travel policy"],
      ].map(([kind, title]) => (
        <MenuRow
          key={kind}
          title={title}
          icon="options-outline"
          onPress={() => navigation.navigate("VendorSetup", { kind })}
        />
      ))}
      <MenuRow
        title="Calendar & availability"
        icon="calendar-outline"
        onPress={() => navigation.navigate("VendorCalendar")}
      />
      {vendorModules.map(([module, title, , , icon]) => (
        <MenuRow
          key={module}
          title={title}
          icon={icon}
          onPress={() => navigation.navigate("VendorModule", { module })}
        />
      ))}
      <MenuRow title="Partner Academy" icon="school-outline" onPress={() => navigation.navigate("VendorAcademy")} />
      <MenuRow title="Partner Launchpad" icon="checkmark-circle-outline" onPress={() => navigation.navigate("VendorLaunchpad")} />
      <MenuRow title="External bookings" icon="calendar-outline" onPress={() => navigation.navigate("VendorExternalBookings")} />
      <MenuRow title="Business & Legal · Agreements" icon="document-text-outline" onPress={() => navigation.navigate("VendorAgreements")} />
      <MenuRow title="Growth Meetings" icon="people-outline" onPress={() => navigation.navigate("VendorMeetings")} />
      <MenuRow title="Campaign Management" icon="megaphone-outline" onPress={() => navigation.navigate("VendorCampaigns")} />
      <MenuRow title="Social Media Links" icon="link-outline" onPress={() => navigation.navigate("VendorSocialLinks")} />
      <MenuRow
        title="Profile & Hub"
        icon="business-outline"
        onPress={() => navigation.navigate("Profile")}
      />
    </Page>
  );
}
export function VendorModule({ route, navigation }: any) {
  if (route.params.module === "portfolio") return <VendorPortfolio />;
  if (route.params.module === "analytics") return <VendorAnalytics navigation={navigation} />;
  if (route.params.module === "payments")
    return <VendorPayments navigation={navigation} />;
  if (route.params.module === "reviews")
    return <VendorReviews navigation={navigation} />;
  return (
    <VendorModuleBody
      key={route.params.module}
      route={route}
      navigation={navigation}
    />
  );
}
function VendorModuleBody({ route, navigation }: any) {
  const key = route.params.module;
  const module = vendorModules.find((m) => m[0] === key)!;
  const config = vendorCollections[key as keyof typeof vendorCollections];
  const r = useResource(external, config?.path || module[2]);
  const a = useAction();
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("All");
  const recordId = route.params.recordId;
  const rows = vendorPipeline(
    r.data[config?.collection || module[3]] || [],
    stage,
    query,
  ).filter((row: Data) => !recordId || id(row) === recordId);
  const add = ["services", "availability", "portfolio", "documents"].includes(
    key,
  );
  return (
    <Page
      {...r}
      title={module[1]}
      subtitle="Connected to your STARVNT workspace."
    >
      <ErrorNotice message={a.error} />
      {key === "documents" && (
        <Button
          title="PAN, GST & bank verification"
          secondary
          onPress={() => navigation.navigate("VendorFinancial")}
        />
      )}
      {key === "availability" && (
        <Button
          title="Open calendar & partial-day availability"
          secondary
          onPress={() => navigation.navigate("VendorCalendar")}
        />
      )}
      {add && (
        <Button
          title={`Add ${key === "availability" ? "unavailable date" : key === "services" ? "service" : key === "portfolio" ? "portfolio project" : "document"}`}
          onPress={() => navigation.navigate("VendorForm", { kind: key })}
        />
      )}
      {key === "payments" && (
        <FinancialSummary truth={r.data.financialTruth || r.data} />
      )}
      {key === "analytics" && (
        <Stats
          items={Object.entries(r.data)
            .filter(([k, v]) => typeof v === "number")
            .map(([k, v]) => [
              human(k.replace(/([a-z])([A-Z])/g, "$1 $2")),
              Number(v),
            ])}
        />
      )}
      {module[3] && (
        <Field
          label="Search this section"
          value={query}
          onChangeText={setQuery}
        />
      )}
      {key === "quotes" && (
        <Choice
          label="Quote pipeline"
          value={stage}
          values={[
            "All",
            "DRAFT",
            "SUBMITTED",
            "APPROVED",
            "REJECTED",
            "EXPIRED",
          ]}
          onChange={setStage}
        />
      )}
      {recordId && !r.loading && !r.error && rows.length === 0 && <Empty title="Record unavailable" description="This record is unavailable or is not authorized for your account." />}
      {rows.map((row) => (
        <Card key={id(row)}>
          <Pill>{human(row.status || row.visibility || "Available")}</Pill>
          {key === "portfolio" && row.url && (
            <Image
              source={{ uri: row.thumbnailUrl || row.url }}
              style={{ width: "100%", height: 200, borderRadius: 16 }}
              accessibilityLabel={row.title || "Portfolio image"}
            />
          )}
          <Txt bold size={21}>
            {row.name ||
              row.title ||
              row.serviceName ||
              row.projectName ||
              row.clientName ||
              row.reason ||
              "Service"}
          </Txt>
          {row.eventDate || row.date ? (
            <Txt muted>{date(row.eventDate || row.date)}</Txt>
          ) : null}
          {row.pricingBreakdown && (
            <Txt bold>{money(row.pricingBreakdown.totalAmount)}</Txt>
          )}
          {row.pricing && (
            <Txt bold>
              {money(row.pricing.basePrice)} / {row.pricing.unit || "event"}
            </Txt>
          )}
          {row.executionStatus && <Txt muted>{human(row.executionStatus)}</Txt>}
          {key === "documents" && (
            <>
              <Txt muted>
                {human(row.type)} · {row.fileName}
              </Txt>
              {!!row.notes && <Txt>{row.notes}</Txt>}
              {!!row.expiryDate && <Txt>Expires: {date(row.expiryDate)}</Txt>}
              {!!row.manualReview?.required && (
                <Txt muted>
                  Review: {human(row.manualReview.status)} ·{" "}
                  {row.manualReview.reason}
                </Txt>
              )}
              {row.contentAccess && row.contentAccess !== 'NO_FILE' && (
                <Button
                  title="Open document"
                  secondary
                  busy={a.busy}
                  onPress={() => {
                    void a.run(async () => {
                      await openPrivateMedia(external, `/vendor/documents/${id(row)}/content`, id(row));
                    });
                  }}
                />
              )}
              <Button
                title="Remove document record"
                secondary
                busy={a.busy}
                onPress={() =>
                  confirm(
                    "Remove this document record?",
                    "Your verification status is determined by the server.",
                    () => {
                      void a.run(async () => {
                        await external.call(
                          `/vendor/documents/${id(row)}`,
                          "DELETE",
                        );
                        r.refresh();
                      });
                    },
                  )
                }
              />
            </>
          )}
          {key === "enquiries" && (
            <>
              <Txt muted>{row.customer?.fullName || row.clientName}</Txt>
              {row.hasQuote !== false && <Button title="Review existing quotes" secondary onPress={() => navigation.navigate("VendorModule", { module: "quotes" })} />}
              {row.hasQuote === false && ["NEW", "VIEWED", "RESPONDED"].includes(row.status) && (
                <Button
                  title="Prepare a quote"
                  onPress={() =>
                    navigation.navigate("VendorForm", {
                      kind: "quote",
                      item: row,
                    })
                  }
                />
              )}
              {row.status !== "DECLINED" && row.status !== "EXPIRED" && (
                <Button
                  title="Open conversation"
                  secondary
                  busy={a.busy}
                  onPress={() => {
                    void a.run(async () => {
                      const d = await external.call(
                        `/vendor/messages/context/opportunity/${id(row)}`,
                        "POST",
                      );
                      navigation.navigate("Chat", {
                        kind: "thread",
                        threadId: id(d.thread),
                        vendor: true,
                      });
                    });
                  }}
                />
              )}
              {["NEW", "VIEWED"].includes(row.status) && (
                <Button
                  title="Decline enquiry"
                  secondary
                  onPress={() => navigation.navigate("VendorForm", { kind: "decline", item: row })}
                />
              )}
            </>
          )}
          {key === "quotes" && (
            <>
              <Txt muted>{row.notes}</Txt>
              <Txt muted>{row.customer?.fullName || row.customer?.email}</Txt>
              <Button
                title="Review quote & history"
                secondary
                onPress={() =>
                  navigation.navigate("VendorQuote", { quoteId: id(row) })
                }
              />
              {["DRAFT", "SUBMITTED"].includes(row.status) && (
                <Button
                  title="Revise offer"
                  secondary
                  onPress={() =>
                    navigation.navigate("VendorForm", {
                      kind: "quote",
                      item: row,
                      revise: true,
                    })
                  }
                />
              )}
            </>
          )}
          {key === "bookings" && (
            <>
              <Txt>{row.bookingReference}</Txt>
              <Txt muted>{human(row.paymentStatus)}</Txt>
              <Button
                title="Booking actions"
                onPress={() =>
                  navigation.navigate("VendorBooking", { booking: row })
                }
              />
            </>
          )}
          {key === "reviews" && (
            <>
              <Txt bold>{row.rating} / 5</Txt>
              <Txt>{row.comment || row.text}</Txt>
              {row.vendorReply ? (
                <Txt muted>Your reply: {row.vendorReply.text}</Txt>
              ) : null}
              <Button
                title="Reply to review"
                secondary
                onPress={() =>
                  navigation.navigate("VendorForm", {
                    kind: "review",
                    item: row,
                  })
                }
              />
            </>
          )}
          {key === "services" && (
            <Button
              title="Edit service"
              secondary
              onPress={() =>
                navigation.navigate("VendorForm", {
                  kind: "services",
                  item: row,
                })
              }
            />
          )}
          {["services", "availability"].includes(key) && (
            <Button
              title={
                key === "availability"
                  ? "Make this date available"
                  : "Remove service"
              }
              secondary
              busy={a.busy}
              onPress={() =>
                confirm(
                  "Confirm this change?",
                  key === "availability"
                    ? "This removes the unavailable date from your calendar."
                    : "The server will apply this change to your service catalogue.",
                  () => {
                    void a.run(async () => {
                      await external.call(`${module[2]}/${id(row)}`, "DELETE");
                      r.refresh();
                    });
                  },
                )
              }
            />
          )}
        </Card>
      ))}
      {module[3] && !rows.length && (
        <Empty
          title={query ? "No matches" : `No ${module[1].toLowerCase()} yet`}
        />
      )}
    </Page>
  );
}
export function VendorForm({ route, navigation }: any) {
  return (
    <VendorFormBody
      key={`${route.params.kind}-${id(route.params.item || {})}-${!!route.params.revise}`}
      route={route}
      navigation={navigation}
    />
  );
}
function VendorFormBody({ route, navigation }: any) {
  const { kind, item = {}, revise } = route.params;
  const serviceResources = useResource(external, "/vendor/resources", 0, kind === "services");
  const a = useAction();
  const [form, setForm] = useState<Data>({
    name: item.name || "",
    category: item.category || "",
    pricingType: item.pricing?.pricingType || "FIXED",
    unit: item.pricing?.unit || "event",
    leadTimeDays: String(item.leadTimeDays ?? 7),
    serviceStatus: item.status || "ACTIVE",
    requiredResourceIds: item.requiredResourceIds || [],
    setupBufferMinutes: String(item.setupBufferMinutes ?? 45),
    idempotencyKey: `${Date.now()}-${Math.random()}`,
    taxIncluded: item.pricing?.taxIncluded === false ? "no" : "yes",
    price: String(
      item.pricing?.basePrice ?? item.pricingBreakdown?.basePrice ?? "",
    ),
    travel: String(item.pricingBreakdown?.travelFee || "0"),
    tax: String(
      item.pricingBreakdown?.additionalFee ??
        item.pricingBreakdown?.taxAmount ??
        "0",
    ),
    equipment: String(item.pricingBreakdown?.equipmentFee || "0"),
    setup: String(item.pricingBreakdown?.setupFee || "0"),
    notes: item.notes || "",
    date: "",
    reason: "",
    type: "OTHER",
    documentNumber: "",
    title: "",
    description: "",
  });
  const [asset, setAsset] = useState<Data | null>(null);
  const field = (
    key: string,
    label: string,
    numeric = false,
    multiline = false,
  ) => (
    <Field
      key={key}
      label={label}
      value={form[key]}
      keyboardType={numeric ? "decimal-pad" : "default"}
      multiline={multiline}
      onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
    />
  );
  async function submit() {
    if (kind === "services") {
      if (
        !form.name.trim() ||
        !form.category.trim() ||
        !Number.isFinite(Number(form.price)) ||
        Number(form.price) < 0 ||
        !form.price.trim() ||
        !Number.isInteger(Number(form.leadTimeDays)) ||
        Number(form.leadTimeDays) < 0 ||
        !form.leadTimeDays.trim() ||
        !form.unit.trim()
      )
        throw new Error("Enter a service name, category, and valid price.");
      const result = await external.call(
        `/vendor/services${id(item) ? `/${id(item)}` : ""}`,
        id(item) ? "PUT" : "POST",
        {
          name: form.name.trim(),
          category: form.category.trim(),
          pricing: {
            ...item.pricing,
            pricingType: form.pricingType,
            basePrice: Number(form.price),
            unit: form.unit.trim(),
            taxIncluded: form.taxIncluded === "yes",
          },
          leadTimeDays: Number(form.leadTimeDays),
          status: form.serviceStatus,
        },
      );

      await external.call(`/vendor/services/${id(result.service) || id(item)}/resources`, "PUT", { requiredResourceIds: form.requiredResourceIds, setupBufferMinutes: Number(form.setupBufferMinutes) });
    } else if (kind === "availability") {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(form.date) ||
        Number.isNaN(Date.parse(form.date))
      )
        throw new Error("Enter a valid date in YYYY-MM-DD format.");
      await external.call("/vendor/availability/blockouts", "POST", {
        date: form.date,
        idempotencyKey: form.idempotencyKey,
        allDay: true,
        reason: form.reason,
      });
    } else if (kind === "decline") {
      const reason = form.reason.trim();
      if (!reason) throw new Error("Enter a reason for declining this enquiry.");
      await external.call(`/vendor/opportunities/${encodeURIComponent(id(item))}/decline`, "POST", { reason });
    } else if (kind === "quote") {
      const pricingBreakdown = quotePricing({
        basePrice: form.price,
        travelFee: form.travel,
        equipmentFee: form.equipment,
        setupFee: form.setup,
        additionalFee: form.tax,
      });
      await external.call(
        revise ? `/vendor/quotes/${id(item)}/revise` : "/quotes",
        "POST",
        {
          opportunityId: revise ? undefined : id(item),
          requestKey: revise ? undefined : form.idempotencyKey,
          expectedEnquiryUpdatedAt: revise ? undefined : item.updatedAt,
          expectedCommercialVersion: revise ? item.commercialSnapshot?.version ?? 0 : undefined,
          customerId: item.customer?._id || item.customer,
          vendorServiceId: item.vendorService,
          serviceName: item.serviceName,
          eventDate: item.eventDate,
          serviceLocation: item.serviceLocation,
          notes: form.notes,
          pricingBreakdown,
          status: "SUBMITTED",
        },
      );
    } else if (kind === "review") {
      if (!form.notes.trim()) throw new Error("Write a reply before sending.");
      await external.call(`/vendor/reviews/${id(item)}/reply`, "POST", {
        text: form.notes,
      });
    } else if (kind === "documents") {
      if (!form.title.trim()) throw new Error("Enter a document title.");
      await external.call("/vendor/documents", "POST", {
        title: form.title,
        type: form.type,
        documentNumber: form.documentNumber,
        fileUrl: asset?.url,
        fileName: asset?.filename,
        fileSize: asset?.fileSize,
        notes: form.notes,
      });
    } else if (kind === "portfolio") {
      if (!asset?.url || !form.title.trim())
        throw new Error("Add a project title and upload a photo or video.");
      await external.call("/vendor/portfolio/item", "POST", {
        title: form.title,
        projectName: form.title,
        description: form.description,
        url: asset.url,
        thumbnailUrl: asset.thumbnailUrl,
        mediaType: asset.resourceType,
        visibility: "PUBLIC",
      });
    }
    navigation.goBack();
  }
  return (
    <Page
      title={
        kind === "quote"
          ? revise
            ? "Refine your offer"
            : "Make a great first offer"
          : kind === "decline"
            ? "Decline enquiry"
            : `Your ${kind === "availability" ? "unavailable date" : kind === "review" ? "review reply" : human(kind)}`
      }
    >
      {kind === "services" && (
        <>
          {field("name", "Service name")}
          <VendorCategoryPicker label="Service category" value={form.category || ""} onChange={(category) => setForm(current => ({ ...current, category }))} />
          {field("price", "Base price in ₹", true)}
          <Choice
            label="Pricing model"
            values={["FIXED", "HOURLY", "PER_PERSON", "TIERED", "CUSTOM"]}
            value={form.pricingType}
            onChange={(v) => setForm((f) => ({ ...f, pricingType: v }))}
          />
          {field("unit", "Price unit (event, hour, guest…)")}
          <Choice
            label="Tax included"
            values={["yes", "no"]}
            value={form.taxIncluded}
            onChange={(v) => setForm((f) => ({ ...f, taxIncluded: v }))}
          />
          {field("leadTimeDays", "Lead time in days", true)}
          {field("setupBufferMinutes", "Setup / teardown buffer (minutes)", true)}
          <MultiChoice label="Dedicated service resources" values={(serviceResources.data.resources || []).map((resource: Data) => id(resource))} labels={Object.fromEntries((serviceResources.data.resources || []).map((resource: Data) => [id(resource), resource.name]))} selected={form.requiredResourceIds} onChange={requiredResourceIds => setForm(current => ({ ...current, requiredResourceIds }))} />
          <Choice
            label="Service status"
            values={["DRAFT", "ACTIVE", "PAUSED", "ARCHIVED"]}
            value={form.serviceStatus}
            onChange={(v) => setForm((f) => ({ ...f, serviceStatus: v }))}
          />
        </>
      )}
      {kind === "availability" && (
        <>
          {field("date", "Date (YYYY-MM-DD)")}
          {field("reason", "Reason")}
        </>
      )}
      {kind === "decline" && <>
        <Txt>The customer will no longer receive a quote from your business for this enquiry.</Txt>
        <Field label="Reason for declining" value={form.reason} multiline maxLength={500} editable={!a.busy}
          onChangeText={reason => setForm(current => ({ ...current, reason }))} />
      </>}
      {kind === "quote" && (
        <>
          <Card>
            <Txt bold>{item.serviceName}</Txt>
            <Txt muted>{date(item.eventDate)}</Txt>
          </Card>
          {field("price", "Base price in ₹", true)}
          {field("travel", "Travel fee in ₹", true)}
          {field("equipment", "Equipment fee in ₹", true)}
          {field("setup", "Setup fee in ₹", true)}
          {field("tax", "Additional charges in ₹", true)}
          <VendorMessageField
            label="Proposal notes"
            value={form.notes}
            onChange={(notes) => setForm((current) => ({ ...current, notes }))}
            context={{ type: revise ? "quote" : "opportunity", id: id(item) }}
            disabled={a.busy}
          />
          <Txt bold>
            Total{" "}
            {money(
              Number(form.price) +
                Number(form.travel) +
                Number(form.equipment) +
                Number(form.setup) +
                Number(form.tax),
            )}
          </Txt>
        </>
      )}
      {kind === "review" && (
        <VendorMessageField
          label="Your reply"
          value={form.notes}
          onChange={(notes) => setForm((current) => ({ ...current, notes }))}
          context={{ type: "review", id: id(item) }}
          disabled={a.busy}
        />
      )}
      {["portfolio", "documents"].includes(kind) && (
        <>
          {field(
            "title",
            kind === "portfolio" ? "Project title" : "Document title",
          )}
          {kind === "portfolio" ? (
            field("description", "Project description", false, true)
          ) : (
            <>
              <Choice
                label="Document type"
                value={form.type}
                values={["OTHER", "PAN", "GST"]}
                onChange={(v) => setForm((f) => ({ ...f, type: v }))}
              />
              {field("documentNumber", "Document number")}
              {field("notes", "Notes", false, true)}
            </>
          )}
          <Button
            title={
              asset ? `${kind === 'documents' ? 'Selected' : 'Uploaded'}: ${asset.filename}` : "Choose a file"
            }
            secondary
            busy={a.busy}
            onPress={() => {
              void a.run(async () => {
                const d = kind === 'documents' ? await pickPrivateDocument() : await pickUpload(kind === "portfolio");
                if (d) setAsset(d);
              });
            }}
          />
        </>
      )}
      <ErrorNotice message={a.error} />
      <Button
        title={kind === "quote" ? "Send offer to customer" : kind === "decline" ? "Decline enquiry" : "Save changes"}
        busy={a.busy}
        onPress={() => {
          void a.run(submit);
        }}
      />
    </Page>
  );
}
export { VendorBooking } from "./VendorBooking";
