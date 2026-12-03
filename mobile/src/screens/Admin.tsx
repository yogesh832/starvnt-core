import { AdminAvailability } from './AdminAvailability';
import { RevenueCrm } from './RevenueCrm';
import { AdminFinance } from './AdminFinance';
import { ProductMetrics } from './ProductMetrics';
import React, { useEffect, useMemo, useState } from "react";
import { usePush } from "../Push";
import { Platform, View } from "react-native";
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { adminListQuery, adminListTabs } from "../adminListQuery";
import { couponFormPayload } from "../adminOperations";
import { EventDateField } from "../EventFields";
import { shareReport } from "../api/documents";
import { AdminBooking } from "./AdminBooking";
import { AdminEvent } from "./AdminEvent";
import { internal } from "../api/runtime";
import type { Data } from "../api/client";
import { useSession } from "../auth/Session";
import { openEvidence } from "./AdminActions";
import { openPrivateMedia } from '../privateMedia';
import { adminModules, visibleModules } from "../adminModules";
import { GrowthBanner, GrowthMetrics, GrowthRow, GrowthTabs } from '../GrowthDesign';
import {
  type AdminNotification,
  loadAdminNotifications,
  notificationReadKey,
} from "../../../web/src/lib/adminNotifications";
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
  money,
  Page,
  Pill,
  Stats,
  Txt,
  useAction,
  useResource,
} from "../ui";

export { AdminHome } from "./Dashboards";
const notificationIcon = (category: string) => category === 'Important' ? 'alert-circle-outline' :
  category === 'Sales' ? 'people-outline' : category === 'Operations' ? 'clipboard-outline' : 'notifications-outline';
type GrowthNotification = AdminNotification & { readKey: string };
const readKeyPattern = /^[a-f0-9]{32}$/;
const readLimit = 48;

export function AdminNotifications({ navigation, route }: any) {
  const { revision } = usePush();
  const { admin, can } = useSession();
  const source = useMemo(
    () => ({
      ...internal,
      call: async () => {
        const result = await loadAdminNotifications(can, path => internal.call(path));
        const items = await Promise.all(result.items.map(async item => ({
          ...item,
          readKey: (await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, notificationReadKey(item))).slice(0, 32),
        })));
        return { ...result, items };
      },
    }),
    [admin],
  );
  const r = useResource(source, "notifications");
  useEffect(() => {
    if (revision) void r.refresh();
  }, [revision]);
  const [read, setRead] = useState<string[]>([]);
  const [readReady, setReadReady] = useState(false);
  const owner = admin ? id(admin) : '';
  const storageKey = owner && /^[a-zA-Z0-9_-]+$/.test(owner) ? `starvnt.growth.read.${owner}` : '';
  useEffect(() => {
    if (!storageKey) return;
    let active = true;
    async function restoreRead() {
      try {
        const raw = Platform.OS === 'web' ? localStorage.getItem(storageKey) : await SecureStore.getItemAsync(storageKey);
        const saved = raw ? JSON.parse(raw) : [];
        if (active && Array.isArray(saved)) setRead(previous => [...new Set([...saved.filter(key => typeof key === 'string' && readKeyPattern.test(key)), ...previous])].slice(-readLimit));
      } catch {}
      finally { if (active) setReadReady(true); }
    }
    void restoreRead();
    return () => { active = false; };
  }, [storageKey]);
  useEffect(() => {
    if (!storageKey || !readReady) return;
    const value = JSON.stringify(read);
    if (Platform.OS === 'web') {
      try { localStorage.setItem(storageKey, value); } catch {}
    } else {
      void SecureStore.setItemAsync(storageKey, value).catch(() => {});
    }
  }, [storageKey, readReady, read]);
  const [filter, setFilter] = useState('All');
  const acknowledged = route.params?.acknowledged;
  useEffect(() => {
    if (typeof acknowledged !== 'string' || !readKeyPattern.test(acknowledged)) return;
    setRead(previous => [...previous.filter(key => key !== acknowledged), acknowledged].slice(-readLimit));
    navigation.setParams({ acknowledged: undefined });
  }, [acknowledged, navigation]);
  const items: GrowthNotification[] = r.data.items || [];
  const unread = items.filter(item => !read.includes(item.readKey));
  const important = items.filter(item => item.category === 'Important');
  const visible = filter === 'Unread' ? unread : filter === 'Important' ? important :
    filter === 'Operations' ? items.filter(item => item.category === 'Operations') : items;
  return (
    <Page
      {...r}
      title="Notification Centre"
      subtitle="Review growth and operations updates."
    >
      <GrowthBanner title="Stay updated" subtitle="Review alerts and open their source queues." icon="notifications-outline" dark />
      {r.data.incomplete && (
        <ErrorNotice message="Some sources could not be refreshed. Available updates are shown below." />
      )}
      <GrowthMetrics items={[
        { label: 'All updates', value: items.length, icon: 'notifications-outline' },
        { label: 'Unread', value: unread.length, icon: 'mail-unread-outline' },
        { label: 'Important', value: important.length, icon: 'alert-circle-outline', color: '#a43342' },
      ]} />
      <GrowthTabs options={['All', 'Unread', 'Important', 'Operations']} active={filter} onChange={setFilter} />
      {unread.length > 0 && <Button
        title="Mark current updates as read"
        secondary
        onPress={() => setRead(previous => [...new Set([...previous, ...unread.map(item => item.readKey)])].slice(-readLimit))}
      />}
      {visible.map(item => <GrowthRow key={item.id} title={item.title} subtitle={item.body}
        icon={notificationIcon(item.category)} status={read.includes(item.readKey) ? 'Read' : 'New'}
        onPress={() => navigation.navigate('GrowthNotice', { item, read: read.includes(item.readKey) })} />)}
      {!visible.length && <Empty title="No updates in this view" description="New activity appears here as Core queues change." />}
    </Page>
  );
}

export function GrowthNotice({ navigation, route }: any) {
  const { admin, activeDomain } = useSession();
  const item = route.params?.item;
  if (activeDomain !== 'admin' || !item) return null;
  const destination = new URL(item.to, 'https://app.starvnt.com');
  const key = destination.pathname.split('/').pop();
  const module = visibleModules(admin).find(module => module.key === key);
  return <Page title="Notification details">
    <Card>
      <Pill>{item.category}</Pill>
      <Txt bold size={20}>{item.title}</Txt>
      <Txt>{item.body}</Txt>
      {!!item.createdAt && <Txt muted size={12}>{new Date(item.createdAt).toLocaleString()}</Txt>}
    </Card>
    {module && <GrowthRow title={`Open ${module.title}`} icon={notificationIcon(item.category)}
      onPress={() => navigation.navigate('AdminModule', { module: key, tab: destination.searchParams.get('tab') || undefined })} />}
    {!route.params.read && <Button title="Mark as read" secondary onPress={() =>
      navigation.popTo('Main', { screen: 'CoreUpdates', params: { acknowledged: item.readKey } })} />}
  </Page>;
}
export function AdminModule({ route, navigation }: any) {
  const { admin, can } = useSession();
  const module = adminModules.find((m) => m.key === route.params.module)!;
  const allowed = visibleModules(admin).includes(module);
  if (!allowed)
    return (
      <Page title="Access unavailable">
        <Txt>Your account does not have access to this module.</Txt>
      </Page>
    );
  if (module.key === "availability") return <AdminAvailability />;
  if (module.key === "revenueCrm") return <RevenueCrm key={route.params.tab || 'Pipeline'} navigation={navigation} initialView={route.params.tab} />;
  if (module.key === "financeGovernance") return <AdminFinance />;
  if (module.key === "productMetrics") return <ProductMetrics />;
  return (
    <AdminModuleBody
      key={`${module.key}-${route.params.tab || ""}`}
      module={module}
      navigation={navigation}
      can={can}
      initialTab={route.params.tab}
    />
  );
}
function AutomationHealth() {
  const r = useResource(internal, "/automation/stats", 30000);
  const stats = r.data.stats;
  return (
    <Card>
      <Txt bold size={21}>
        Queue & worker health
      </Txt>
      <ErrorNotice message={r.error} retry={r.refresh} />
      {stats && (
        <>
          <Stats
            items={[
              ["Pending", stats.pending],
              ["Processing", stats.processing],
              ["Completed", stats.completed],
              ["Failed", stats.failed],
              ["Dead letter", stats.deadLetter],
            ]}
          />
          {stats.mobilePush && (
            <Card>
              <Txt bold>Mobile push delivery</Txt>
              <Pill>
                {stats.mobilePush.enabled ? "ENABLED" : "NOT CONFIGURED"}
              </Pill>
              <Stats
                items={[
                  ["Queued", stats.mobilePush.counts?.QUEUED || 0],
                  ["Awaiting receipt", stats.mobilePush.counts?.RECEIPT || 0],
                  ["Provider accepted", stats.mobilePush.counts?.SENT || 0],
                  ["Failed", stats.mobilePush.counts?.FAILED || 0],
                ]}
              />
            </Card>
          )}
          {stats.oldestPending?.nextRunAt && (
            <Txt muted>
              Oldest pending run:{" "}
              {new Date(stats.oldestPending.nextRunAt).toLocaleString()}
            </Txt>
          )}
          {stats.nextRetry?.nextRunAt && (
            <Txt muted>
              Next retry: {new Date(stats.nextRetry.nextRunAt).toLocaleString()}
            </Txt>
          )}
          {(stats.workers || []).map((worker: Data) => (
            <Card key={worker.name}>
              <Txt bold>{human(worker.name)}</Txt>
              <Pill>{human(worker.status)}</Pill>
              <Txt>
                {worker.enabled
                  ? worker.healthy
                    ? "Healthy"
                    : "Needs attention"
                  : "Disabled"}
              </Txt>
              {worker.lastHeartbeatAt && (
                <Txt muted>
                  Last heartbeat:{" "}
                  {new Date(worker.lastHeartbeatAt).toLocaleString()}
                </Txt>
              )}
              {!!worker.lastError && <ErrorNotice message={worker.lastError} />}
            </Card>
          ))}
        </>
      )}
    </Card>
  );
}
function AdminModuleBody({ module, navigation, can, initialTab }: any) {
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState("");
  const [applied, setApplied] = useState("");
  const [tab, setTab] = useState(
    adminListTabs[module.key]?.includes(initialTab)
      ? initialTab
      : module.key === "payments" ? "Customer Payments" : "All",
  );
  const [filters, setFilters] = useState<Data>({});
  const [appliedFilters, setAppliedFilters] = useState<Data>({});
  const [advanced, setAdvanced] = useState(false);
  const [cursors, setCursors] = useState<string[]>([""]);
  const request = adminListQuery(
    module,
    page,
    applied,
    tab,
    appliedFilters,
    cursors[page] || "",
  );
  const r = useResource(internal, request.path);
  const exportAction = useAction();
  const rows: Data[] = r.data[request.collection] || [];
  const editable =
    module.key === "users" ||
    (module.key === "coupons" && can("settings.update"));
  const guide = {
    vendors: { title: 'Vendor Onboarding & Verification', subtitle: 'Review registered vendors and verification evidence.', icon: 'storefront-outline' },
    automation: { title: 'Automation Centre', subtitle: 'Inspect queued, completed and failed deliveries.', icon: 'flash-outline' },
    approvals: { title: 'Finance Approval Centre', subtitle: 'Review service finance requests and recorded decisions.', icon: 'checkmark-done-outline' },
    users: { title: 'Team & Permissions', subtitle: 'Manage staff accounts and Core access.', icon: 'people-outline' },
    settings: { title: 'Settings', subtitle: 'Review Core configuration and audit activity.', icon: 'settings-outline' },
    audit: { title: 'Audit Logs', subtitle: 'Review recorded staff and system actions.', icon: 'document-text-outline' },
    reports: { title: 'Founder Executive Reports', subtitle: 'Core business summary for the last 30 days.', icon: 'bar-chart-outline' },
  }[module.key as 'vendors' | 'automation' | 'approvals' | 'users' | 'settings' | 'audit' | 'reports'];
  return (
    <Page
      {...r}
      title={guide?.title || module.title}
    >
      {guide && <GrowthBanner title={guide.title} subtitle={guide.subtitle} icon={guide.icon} dark />}
      {module.key === 'settings' && can('audit.read') && <GrowthRow title="View audit logs" icon="document-text-outline"
        onPress={() => navigation.navigate('AdminModule', { module: 'audit' })} />}
      {module.key === "automation" && <AutomationHealth />}
      {adminListTabs[module.key] && (
        <GrowthTabs
          active={tab}
          options={adminListTabs[module.key].filter(
            (value) =>
              value !== "Pending Approvals" ||
              can("settlements.read") ||
              can("settlements.approve"),
          )}
          onChange={(value) => {
            setTab(value);
            setPage(0);
            setCursors([""]);
          }}
        />
      )}
      {["bookings", "audit", "automation"].includes(module.key) && (
        <>
          <Button
            title={advanced ? "Hide filters" : "More filters"}
            secondary
            onPress={() => setAdvanced((value) => !value)}
          />
          {advanced && (
            <Card>
              {(module.key === "audit"
                ? [
                    ["action", "Action (exact)"],
                    ["actor", "Actor ID"],
                    ["targetType", "Target type"],
                    ["targetId", "Target ID"],
                  ]
                : module.key === "automation"
                  ? [["eventType", "Event type (exact)"]]
                  : [
                      ["vendorId", "Vendor ID (optional)"],
                      ["category", "Category"],
                      ["city", "City"],
                    ]
              ).map(([key, label]) => (
                <Field
                  key={key}
                  label={label}
                  value={filters[key] || ""}
                  onChangeText={(value) =>
                    setFilters((current) => ({ ...current, [key]: value }))
                  }
                />
              ))}
              {module.key === "bookings" && (
                <>
                  {(r.data.vendorsList || []).length > 0 && (
                    <Choice
                      label="Vendor"
                      value={filters.vendorId || "All"}
                      values={[
                        "All",
                        ...r.data.vendorsList.map((vendor: Data) => vendor.id),
                      ]}
                      labels={Object.fromEntries(
                        r.data.vendorsList.map((vendor: Data) => [
                          vendor.id,
                          vendor.name,
                        ]),
                      )}
                      onChange={(value) =>
                        setFilters((current) => ({
                          ...current,
                          vendorId: value,
                        }))
                      }
                    />
                  )}
                  <Choice
                    label="Payment status"
                    value={filters.paymentStatus || "All"}
                    values={["All", "PENDING", "PAYMENT_VERIFIED", "REFUNDED"]}
                    onChange={(value) =>
                      setFilters((current) => ({
                        ...current,
                        paymentStatus: value,
                      }))
                    }
                  />
                  <Choice
                    label="Execution status"
                    value={filters.executionStatus || "All"}
                    values={[
                      "All",
                      "NOT_STARTED",
                      "SERVICE_SCHEDULED",
                      "SERVICE_STARTED",
                      "COMPLETION_SUBMITTED",
                      "COMPLETION_VERIFIED",
                    ]}
                    onChange={(value) =>
                      setFilters((current) => ({
                        ...current,
                        executionStatus: value,
                      }))
                    }
                  />
                  <Choice
                    label="Settlement status"
                    value={filters.settlementStatus || "All"}
                    values={[
                      "All",
                      "NOT_ELIGIBLE",
                      "SETTLEMENT_ELIGIBLE",
                      "SETTLED",
                    ]}
                    onChange={(value) =>
                      setFilters((current) => ({
                        ...current,
                        settlementStatus: value,
                      }))
                    }
                  />
                </>
              )}
              <Button
                title="Apply filters"
                secondary
                onPress={() => {
                  setAppliedFilters({ ...filters });
                  setPage(0);
                  setCursors([""]);
                }}
              />
              <Button
                title="Clear filters"
                secondary
                onPress={() => {
                  setFilters({});
                  setAppliedFilters({});
                  setPage(0);
                  setCursors([""]);
                }}
              />
            </Card>
          )}
        </>
      )}
      {module.key === "reports" && (
        <>
          {r.data.metrics && <GrowthMetrics items={[
            { label: 'New customers', value: r.data.metrics.newCustomers, icon: 'people-outline' },
            { label: 'Bookings created', value: r.data.metrics.bookings, icon: 'calendar-outline' },
            { label: 'Posted platform fees', value: money(r.data.metrics.revenue), icon: 'wallet-outline' },
            { label: 'Average vendor review', value: r.data.metrics.averageRating == null ? '—' : Number(r.data.metrics.averageRating).toFixed(2), icon: 'star-outline' },
          ]} />}
          <ErrorNotice message={exportAction.error} />
          <Button
            title="Export & share report CSV"
            secondary
            busy={exportAction.busy}
            onPress={() => {
              void exportAction.run(() => shareReport(internal));
            }}
          />
        </>
      )}
      {editable && (
        <Button
          title={module.key === "users" ? "Create admin" : "Create coupon"}
          onPress={() =>
            navigation.navigate(
              module.key === "users" ? "AdminAccess" : "AdminForm",
              { kind: module.key },
            )
          }
        />
      )}
      {module.paged && request.collection !== "approvals" && (
        <>
          <Field
            label="Search"
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={() => {
              setApplied(query.trim());
              setPage(0);
            }}
          />
          <Button
            title="Search records"
            secondary
            onPress={() => {
              setApplied(query.trim());
              setPage(0);
            }}
          />
        </>
      )}
      {r.data.stats && (
        <Stats
          items={Object.entries(r.data.stats)
            .filter(([k, v]) => typeof v === "number")
            .map(([k, v]) => [
              human(k.replace(/([a-z])([A-Z])/g, "$1 $2")),
              /amount|gmv|revenue|collected|balance|released|refunds|settlements/i.test(
                k,
              ) && !/count$/i.test(k)
                ? money(v)
                : String(v),
            ])}
        />
      )}
      {rows.map((row, index) => module.key === 'vendors' ? (
        <GrowthRow key={id(row)} title={row.businessName || 'Vendor'}
          subtitle={[human(row.category), row.location, row.pendingDocumentCount ? `${row.pendingDocumentCount} pending documents` : ''].filter(Boolean).join(' · ')}
          status={row.verification?.isVerified ? 'Verified' : human(row.status)} icon="storefront-outline"
          onPress={() => navigation.navigate('AdminRecord', { module: 'vendors', record: row })} />
      ) : (
        <Card
          key={id(row) || row.key || index}
          onPress={() =>
            navigation.navigate("AdminRecord", {
              module: request.recordModule,
              record: row,
            })
          }
        >
          <Pill>
            {human(
              row.status ||
                row.bookingStatus ||
                row.role ||
                row.discountType ||
                "Record",
            )}
          </Pill>
          <Txt bold size={20}>
            {row.businessName ||
              row.fullName ||
              row.title ||
              row.bookingReference ||
              row.report ||
              row.code ||
              row.label ||
              row.eventType ||
              row.action ||
              row.type ||
              module.title}
          </Txt>
          <Txt muted>
            {row.email ||
              row.party ||
              row.customerName ||
              row.serviceName ||
              row.description ||
              row.reason ||
              row.actorEmail ||
              ""}
          </Txt>
          {row.eventDate && <Txt>{date(row.eventDate)}</Txt>}
          {row.totalAmount != null && <Txt bold>{money(row.totalAmount)}</Txt>}
          {row.amount != null && <Txt bold>{money(row.amount)}</Txt>}
          {row.date && <Txt muted>{new Date(row.date).toLocaleString()}</Txt>}
          {row.value != null && typeof row.value !== "object" && (
            <Txt>{String(row.value)}</Txt>
          )}
        </Card>
      ))}
      {!rows.length && <Empty title="No records to show" />}
      {((module.paged && request.collection !== "approvals") ||
        module.key === "audit") && (
        <View style={{ gap: 10 }}>
          <Txt muted>
            Page {page + 1} · {r.data.total ?? rows.length} records
          </Txt>
          {page > 0 && (
            <Button
              title="Previous page"
              secondary
              onPress={() => setPage((v) => v - 1)}
            />
          )}
          <Button
            title="Next page"
            secondary
            disabled={
              r.data.total != null
                ? (page + 1) * 20 >= r.data.total
                : rows.length < 20
            }
            onPress={() => {
              if (module.key === "audit")
                setCursors((current) => [
                  ...current.slice(0, page + 1),
                  rows[rows.length - 1]?.createdAt || "",
                ]);
              setPage((v) => v + 1);
            }}
          />
        </View>
      )}
    </Page>
  );
}
export function AdminRecord(props: any) {
  const key = `${props.route.params.module}-${id(props.route.params.record)}`;
  if (props.route.params.module === "events")
    return <AdminEvent key={key} {...props} />;
  return props.route.params.module === "bookings" ? (
    <AdminBooking key={key} {...props} />
  ) : (
    <AdminRecordBody key={key} {...props} />
  );
}
function AdminRecordBody({ route, navigation }: any) {
  const { module, record: row } = route.params;
  const { can, admin } = useSession();
  const a = useAction();
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const details = Object.entries(row).filter(
    ([k, v]) =>
      typeof v !== "object" && v != null && !["_id", "__v", "id"].includes(k),
  );
  const mutate = (title: string, path: string, body: Data = {}) =>
    confirm(
      title,
      "Core validates your permissions, records the change, and enforces the applicable business rules.",
      () => {
        void a.run(async () => {
          if (!reason.trim())
            throw new Error("Add a reason before applying this action.");
          await internal.call(path, "POST", { reason, notes: reason, ...body });
          navigation.goBack();
        });
      },
    );
  return (
    <Page
      title={
        row.businessName ||
        row.fullName ||
        row.bookingReference ||
        row.title ||
        row.code ||
        "Record details"
      }
    >
      <Card>
        {details.map(([k, v]) => (
          <View key={k} style={{ gap: 3 }}>
            <Txt muted size={12}>
              {human(k.replace(/([a-z])([A-Z])/g, "$1 $2"))}
            </Txt>
            <Txt>{typeof v === "boolean" ? (v ? "Yes" : "No") : String(v)}</Txt>
          </View>
        ))}
      </Card>
      <Field
        label="Reason / review notes"
        value={reason}
        onChangeText={setReason}
        multiline
      />
      <ErrorNotice message={a.error} />
      {module === "users" &&
        admin?.role === "SUPER_ADMIN" &&
        row.role !== "SUPER_ADMIN" && (
          <Button
            title={row.status === "ACTIVE" ? "Disable admin" : "Enable admin"}
            secondary
            busy={a.busy}
            onPress={() =>
              mutate(
                "Change admin access?",
                `/users/${id(row)}/${row.status === "ACTIVE" ? "disable" : "enable"}`,
              )
            }
          />
        )}
      {module === "users" &&
        admin?.role === "SUPER_ADMIN" &&
        row.role !== "SUPER_ADMIN" && (
          <Button
            title="Edit role & permissions"
            secondary
            onPress={() => navigation.navigate("AdminAccess", { item: row })}
          />
        )}
      {module === "bookings" &&
        [
          ["refund", "payments.refund", "Request refund"],
          ["settle", "settlements.release", "Request settlement"],
          ["fail-and-reassign", "operations.manage", "Report vendor failure"],
        ].map(([action, permission, title]) =>
          can(permission) ? (
            <Button
              key={action}
              title={title}
              secondary
              onPress={() =>
                navigation.navigate("AdminFinance", { booking: row, action })
              }
            />
          ) : null,
        )}
      {module === "vendors" && can("vendors.read") && (
        <Button
          title="Review verification documents"
          onPress={() => navigation.navigate("AdminKyc", { vendorId: id(row) })}
        />
      )}
      {["customers", "vendors"].includes(module) && (
        <>
          {[
            ["edit", "update", "Edit account details"],
            ["restrict", "disable", "Manage restriction"],
            ["deactivate", "delete", "Deactivate account"],
          ].map(
            ([action, permission, title]) =>
              can(`${module}.${permission}`) && (
                <Button
                  key={action}
                  title={title}
                  secondary
                  onPress={() =>
                    navigation.navigate("AdminEntity", {
                      kind: module,
                      item: row,
                      action,
                    })
                  }
                />
              ),
          )}
        </>
      )}
      {module === "customers" && can("customers.update") && (
        <Button
          title={row.isFlagged ? "Remove customer flag" : "Flag customer"}
          secondary
          busy={a.busy}
          onPress={() =>
            mutate(
              "Change customer flag?",
              `/external-users/customers/${id(row)}/flag`,
              { isFlagged: !row.isFlagged },
            )
          }
        />
      )}
      {module === "vendors" && can("vendors.update") && (
        <Button
          title={row.isFlagged ? "Remove vendor flag" : "Flag vendor"}
          secondary
          busy={a.busy}
          onPress={() =>
            mutate(
              "Change vendor flag?",
              `/external-users/organizations/${id(row)}/flag`,
              { isFlagged: !row.isFlagged },
            )
          }
        />
      )}
      {module === "bookings" && (
        <>
          {can("payments.approve") && (
            <>
              <Field
                label="Verified payment ledger reference"
                value={reference}
                onChangeText={setReference}
              />
              <Button
                title="Verify recorded payment"
                secondary
                busy={a.busy}
                onPress={() =>
                  mutate(
                    "Verify payment evidence?",
                    `/operations/bookings/${id(row)}/verify-payment`,
                    { transactionReference: reference },
                  )
                }
              />
            </>
          )}
          {can("operations.manage") && (
            <Button
              title="Validate service completion"
              secondary
              busy={a.busy}
              onPress={() =>
                mutate(
                  "Approve completion?",
                  `/operations/bookings/${id(row)}/validate-completion`,
                  { approved: true },
                )
              }
            />
          )}
        </>
      )}
      {module === "approvals" && (
        <Card>
          <Txt bold>Finance request details</Txt>
          {Object.entries(row.payload || {}).map(([key, value]) => (
            <Txt key={key}>
              {human(key)}: {String(value)}
            </Txt>
          ))}
        </Card>
      )}
      {module === "approvals" &&
        row.status === "APPROVED" &&
        (row.type === "REFUND"
          ? can("payments.refund")
          : can("settlements.release")) && (
          <Button
            title="Review approved finance execution"
            secondary
            disabled={
              row.requestedByEmail?.toLowerCase() ===
              admin?.email?.toLowerCase()
            }
            onPress={() =>
              navigation.navigate("AdminFinance", {
                approval: row,
                booking: { id: row.targetId, bookingReference: row.targetId },
                action: row.type === "REFUND" ? "refund" : "settle",
              })
            }
          />
        )}
      {module === "approvals" &&
        (row.type === "REFUND"
          ? can("payments.refund")
          : can("settlements.approve")) &&
        row.status === "PENDING" && (
          <>
            <Button
              title="Approve request"
              busy={a.busy}
              disabled={
                row.requestedByEmail?.toLowerCase() ===
                admin?.email?.toLowerCase()
              }
              onPress={() =>
                mutate(
                  "Approve finance request?",
                  `/operations/approvals/${id(row)}/approve`,
                )
              }
            />
            <Button
              title="Reject request"
              secondary
              busy={a.busy}
              onPress={() =>
                mutate(
                  "Reject finance request?",
                  `/operations/approvals/${id(row)}/reject`,
                )
              }
            />
          </>
        )}
      {module === "automation" &&
        ["FAILED", "DEAD_LETTER"].includes(row.status) &&
        can("automation.manage") && (
          <Button
            title="Retry delivery"
            secondary
            busy={a.busy}
            onPress={() =>
              mutate(
                "Retry this delivery?",
                `/automation/outbox/${id(row)}/retry`,
              )
            }
          />
        )}
      {module === "settings" && can("settings.update") && (
        <Button
          title="Edit setting"
          secondary
          onPress={() =>
            navigation.navigate("AdminForm", { kind: "settings", item: row })
          }
        />
      )}
      {module === "coupons" && can("settings.update") && (
        <Button
          title="Edit coupon"
          secondary
          onPress={() =>
            navigation.navigate("AdminForm", { kind: "coupons", item: row })
          }
        />
      )}
    </Page>
  );
}
export function AdminKyc({ route }: any) {
  const { vendorId } = route.params;
  const r = useResource(
    internal,
    `/external-users/organizations/${vendorId}/documents`,
  );
  const { can } = useSession();
  const a = useAction();
  const [notes, setNotes] = useState("");
  return (
    <Page {...r} title="Vendor verification">
      <Field
        label="Review notes"
        value={notes}
        onChangeText={setNotes}
        multiline
      />
      <ErrorNotice message={a.error} />
      <Card><Txt bold size={21}>Profile activation</Txt><Pill>{human(r.data.activation?.activationState || r.data.organization?.status)}</Pill><Txt>Onboarding completion: {r.data.activation?.completionPercentage == null ? 'Unavailable' : `${r.data.activation.completionPercentage}%`}</Txt><Txt>Verification: {human(r.data.activation?.readiness?.verificationStatus)}</Txt>{(r.data.activation?.missingRequirements || []).map((item: string) => <Txt key={item}>• {item}</Txt>)}<Txt muted>KYC verification and activation are separate decisions.</Txt>
      {can('vendors.approve') && ['APPROVE', 'REJECT', 'REQUEST_INFORMATION', 'SUSPEND'].map(decision => <Button key={decision} title={human(decision)} secondary busy={a.busy} onPress={() => confirm('Change profile activation?', human(decision), () => { void a.run(async () => { if (!notes.trim()) throw new Error('Enter a reason.'); await internal.call(`/external-users/organizations/${vendorId}/activation`, 'POST', { action: decision, reason: notes, idempotencyKey: `${Date.now()}-${Math.random()}` }); r.refresh(); }); })} />)}
      </Card>
      {(r.data.documents || []).map((doc: Data) => (
        <Card key={id(doc)}>
          <Txt bold>{doc.title}</Txt>
          <Pill>{human(doc.status)}</Pill>
          <Txt>
            {doc.type} · {doc.documentNumber}
          </Txt>
          <Txt muted>{doc.notes}</Txt>
          {can('vendorIdentity.readSensitive') && doc.contentAccess && doc.contentAccess !== 'NO_FILE' && (
            <Button
              title="Open submitted evidence"
              secondary
              busy={a.busy}
              onPress={() => {
                 void a.run(() => openPrivateMedia(internal, `/external-users/organizations/${vendorId}/documents/${id(doc)}/content`, id(doc)));
              }}
            />
          )}
          {can("vendors.approve") && (
            <>
              <Button
                title="Approve document"
                disabled={!notes.trim() || (doc.contentAccess !== 'NO_FILE' && !can('vendorIdentity.readSensitive'))}
                busy={a.busy}
                onPress={() =>
                  confirm(
                    "Approve this document?",
                    "Confirm you have reviewed the submitted evidence.",
                    () => {
                      void a.run(async () => {
                        await internal.call(
                          `/external-users/organizations/${vendorId}/verification`,
                          "POST",
                          { documentId: id(doc), approved: true, notes, expectedDocumentVersion: doc.__v ?? 0 },
                        );
                        r.refresh();
                      });
                    },
                  )
                }
              />
              <Button
                title="Reject document"
                secondary
                busy={a.busy}
                onPress={() => {
                  void a.run(async () => {
                    if (!notes.trim()) throw new Error("Add review notes.");
                    await internal.call(
                      `/external-users/organizations/${vendorId}/manual-review`,
                      "POST",
                      {
                        documentId: id(doc),
                        status: "REJECTED",
                        reason: notes,
                        notes,
                      },
                    );
                    r.refresh();
                  });
                }}
              />
            </>
          )}
        </Card>
      ))}
    </Page>
  );
}
export function AdminForm({ route, navigation }: any) {
  const { kind, item = {} } = route.params;
  const { admin, can } = useSession();
  const a = useAction();
  const [form, setForm] = useState<Data>({
    fullName: "",
    email: "",
    password: "",
    permissions: "",
    code: item.code || "",
    discountType: item.discountType || "PERCENTAGE",
    discountValue: String(item.discountValue || ""),
    minOrderAmount: String(item.minOrderAmount || "0"),
    maxDiscountAmount:
      item.maxDiscountAmount == null ? "" : String(item.maxDiscountAmount),
    usageLimit: item.usageLimit == null ? "" : String(item.usageLimit),
    validUntil: item.validUntil ? String(item.validUntil).slice(0, 10) : "",
    isActive: item.isActive ?? true,
    description: item.description || "",
    value: item.value || "",
    reason: "",
  });
  const allowed =
    kind === "users" ? admin?.role === "SUPER_ADMIN" : can("settings.update");
  const field = (key: string, label: string, secure = false) => (
    <Field
      key={key}
      label={label}
      value={form[key]}
      onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
      secureTextEntry={secure}
      autoCapitalize={key === "email" || secure ? "none" : "sentences"}
    />
  );
  return (
    <Page
      title={
        kind === "users"
          ? "Create admin access"
          : kind === "settings"
            ? item.label
            : "Coupon details"
      }
    >
      {kind === "users" && (
        <>
          {field("fullName", "Full name")}
          {field("email", "Email address")}
          {field("password", "Initial password", true)}
          {field("permissions", "Permissions (comma separated)")}
          <Txt muted>
            Use exact permissions such as customers.read, vendors.read. The
            server validates the list.
          </Txt>
        </>
      )}
      {kind === "settings" && field("value", "Setting value")}
      {kind === "coupons" && (
        <>
          {field("code", "Coupon code")}
          <Choice
            label="Discount type"
            value={form.discountType}
            values={["PERCENTAGE", "AMOUNT"]}
            onChange={(v) => setForm((f) => ({ ...f, discountType: v }))}
          />
          {field("discountValue", "Discount value")}
          {field("minOrderAmount", "Minimum order amount")}
          {field("maxDiscountAmount", "Maximum discount (optional)")}
          {field("usageLimit", "Usage limit (optional)")}
          <EventDateField
            label="Valid until (optional)"
            value={form.validUntil}
            onChange={(validUntil) =>
              setForm((value) => ({ ...value, validUntil }))
            }
          />
          {form.validUntil && (
            <Button
              title="Remove expiry date"
              secondary
              onPress={() => setForm((value) => ({ ...value, validUntil: "" }))}
            />
          )}
          {field("description", "Description")}
          <Choice
            label="Coupon availability"
            value={form.isActive ? "active" : "inactive"}
            values={["active", "inactive"]}
            onChange={(value) =>
              setForm((current) => ({
                ...current,
                isActive: value === "active",
              }))
            }
          />
        </>
      )}
      {field("reason", "Reason for this change")}
      <ErrorNotice message={a.error} />
      <Button
        title="Save changes"
        disabled={!allowed}
        busy={a.busy}
        onPress={() => {
          void a.run(async () => {
            if (!allowed)
              throw new Error(
                "You do not have permission to perform this action.",
              );
            if (!form.reason.trim())
              throw new Error("Enter a reason for the audit log.");
            if (kind === "users")
              await internal.call("/users", "POST", {
                fullName: form.fullName,
                email: form.email,
                password: form.password,
                permissions: form.permissions
                  .split(",")
                  .map((p: string) => p.trim())
                  .filter(Boolean),
                reason: form.reason,
              });
            else if (kind === "settings")
              await internal.call(
                `/settings/${encodeURIComponent(item.key)}`,
                "PUT",
                { value: form.value, reason: form.reason },
              );
            else
              await internal.call(
                `/coupons${id(item) ? `/${id(item)}` : ""}`,
                id(item) ? "PUT" : "POST",
                couponFormPayload(form),
              );
            navigation.goBack();
          });
        }}
      />
    </Page>
  );
}
