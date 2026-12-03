import { VendorBusinessPage } from './VendorBusiness';
import { growthPermissions } from './AdminGrowth';
import React, { useMemo, useState } from "react";
import { external, internal } from "../api/runtime";
import { GrowthBanner, GrowthFunnel, GrowthMetrics, GrowthRow, GrowthTabs } from '../GrowthDesign';
import { useSession } from "../auth/Session";
import { visibleModules } from "../adminModules";
import {
  adminAttention,
  adminDashboardSources,
  dashboardSources,
} from "../dashboardData";
import type { Data } from "../api/client";
import {
  Button,
  Card,
  date,
  Empty,
  ErrorNotice,
  human,
  id,
  MenuRow,
  money,
  Page,
  Pill,
  Stats,
  Txt,
  useResource,
} from "../ui";

export function AdminHome({ navigation }: any) {
  const { admin, can } = useSession();
  const [period, setPeriod] = useState('30 days');
  const leadAccess = can('leads.read');
  const modules = visibleModules(admin);
  const academy = growthPermissions.academy.some(can);
  const meetings = growthPermissions.meetings.some(can);
  const source = useMemo(
    () => ({
      ...internal,
      call: async () => dashboardSources(internal, adminDashboardSources(can)),
    }),
    [admin],
  );
  const r = useResource(source, "dashboard", 30000);
  const leadReport = useResource(internal, `/crm/report?days=${period.split(' ')[0]}`, 0, leadAccess);
  const data = r.data;
  const bookingStats = data.bookings?.stats;
  const eventStats = data.events?.stats;
  return (
    <Page
      {...r}
      title="Growth Dashboard"
      subtitle={`Welcome, ${admin?.fullName || "team"}.`}
    >
      <GrowthBanner title="STARVNT Growth OS" subtitle="Review demand, supply and conversion." icon="trending-up-outline" />
      {leadAccess && <GrowthRow title="Customer Acquisition" subtitle="Find and qualify event requirements" icon="people-outline"
        onPress={() => navigation.navigate('AdminModule', { module: 'revenueCrm', tab: 'Acquisition' })} />}
      {!!data.failed?.length && (
        <ErrorNotice
          message={`Could not refresh: ${data.failed.map(human).join(", ")}. Available data is shown.`}
          retry={r.refresh}
        />
      )}
      <Txt bold>Growth snapshot</Txt>
      <GrowthMetrics items={[
        ...(can('customers.read') ? [{ label: 'Customers in Core', value: data.customers?.total ?? '—', icon: 'people-outline' }] : []),
        ...(can('vendors.read') ? [{ label: 'Vendors in Core', value: data.vendors?.total ?? '—', icon: 'storefront-outline', color: '#995908' }] : []),
        ...(can('events.read') ? [{ label: 'Active events', value: eventStats ?
          Number(eventStats.planning || 0) + Number(eventStats.booked || 0) + Number(eventStats.in_progress || 0) : '—',
          icon: 'calendar-outline', color: '#187447' }] : []),
        ...(can('bookings.read') || can('operations.read') ? [
          { label: 'Booking GMV', value: bookingStats ? money(bookingStats.totalGmv) : '—', icon: 'wallet-outline', color: '#995908' },
        ] : []),
      ]} />
      {leadAccess && <>
        <Txt bold>Acquisition funnel</Txt>
        <GrowthTabs options={['7 days', '30 days', '90 days']} active={period} onChange={setPeriod} />
        {leadReport.loading ? <Txt muted size={13}>Loading lead conversion…</Txt> :
          leadReport.error ? <ErrorNotice message={leadReport.error} retry={leadReport.refresh} /> :
          leadReport.data.available ? <>
            <GrowthFunnel title={`Customer demand · Last ${period}`} items={[
              { label: 'New leads', value: leadReport.data.denominator },
              { label: 'Converted leads', value: leadReport.data.convertedLeads },
            ]} />
            <Txt size={12} muted>Conversion requires a linked confirmed booking with verified payment.</Txt>
          </> : <Txt muted size={13}>Lead report unavailable for this period.</Txt>}
      </>}
      {academy && <MenuRow title="Partner Academy" icon="school-outline" onPress={() => navigation.navigate('AdminAcademy')} />}
      {meetings && <MenuRow title="Growth Meetings" icon="calendar-outline" onPress={() => navigation.navigate('AdminMeetings')} />}
      {adminAttention(data).map((item) => (
        <MenuRow
          key={item.title}
          title={item.title}
          icon="alert-circle-outline"
          onPress={() =>
            navigation.navigate("AdminModule", { module: item.module })
          }
        />
      ))}
      {data.report?.metrics && (
        <Card>
          <Txt bold>Last 30 days</Txt>
          <Stats
            items={[
              ["New customers", data.report.metrics.newCustomers],
              ["Bookings", data.report.metrics.bookings],
              ["Platform fees", money(data.report.metrics.revenue)],
              ["Average review", data.report.metrics.averageRating ?? "—"],
            ]}
          />
        </Card>
      )}
      {!!data.events?.events?.length && (
        <Card>
          <Txt bold size={22}>
            Recent events
          </Txt>
          {data.events.events.map((event: Data) => (
            <MenuRow
              key={id(event)}
              title={event.displayTitle || event.title}
              subtitle={`${event.customerName} · ${human(event.status)} · ${date(event.eventDate)}`}
              onPress={() =>
                navigation.navigate("AdminRecord", {
                  module: "events",
                  record: event,
                })
              }
            />
          ))}
        </Card>
      )}
      {!!data.bookings?.bookings?.length && (
        <Card>
          <Txt bold size={22}>
            Recent bookings
          </Txt>
          {data.bookings.bookings.map((booking: Data) => (
            <MenuRow
              key={id(booking)}
              title={booking.bookingReference || booking.serviceName}
              subtitle={`${human(booking.executionStatus)} · ${money(booking.totalAmount)}`}
              onPress={() =>
                navigation.navigate("AdminRecord", {
                  module: "bookings",
                  record: booking,
                })
              }
            />
          ))}
        </Card>
      )}
      {!!data.audit?.logs?.length && (
        <Card>
          <Txt bold size={22}>
            Recent activity
          </Txt>
          {data.audit.logs.map((log: Data) => (
            <MenuRow
              key={id(log)}
              title={human(log.action)}
              subtitle={`${log.actorEmail || log.actor?.email || ""} · ${date(log.createdAt)}`}
              onPress={() =>
                navigation.navigate("AdminRecord", {
                  module: "audit",
                  record: log,
                })
              }
            />
          ))}
        </Card>
      )}
      {modules.map((module) => (
        <MenuRow
          key={module.key}
          title={module.title}
          onPress={() =>
            navigation.navigate("AdminModule", { module: module.key })
          }
        />
      ))}
      {!modules.length && !academy && !meetings && (
        <Empty
          title="No modules assigned"
          description="An administrator can grant access to the modules you need."
        />
      )}
    </Page>
  );
}

export function VendorHome({ navigation }: any) {
  return <VendorBusinessPage navigation={navigation} />;
}
