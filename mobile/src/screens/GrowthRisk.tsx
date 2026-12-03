import React, { useState } from 'react';
import { internal } from '../api/runtime';
import type { Data } from '../api/client';
import { useSession } from '../auth/Session';
import { GrowthBanner, GrowthMetrics, GrowthRow, GrowthTabs } from '../GrowthDesign';
import { Button, Card, Empty, Page, Pill, Txt, date, human, id, money, useResource } from '../ui';

const options = ['All', 'Under review', 'Resolution proposed', 'Resolved'];
const issueStatus = (value: string) => options.find(option => option.toUpperCase().replaceAll(' ', '_') === value) || human(value);

export function GrowthRisk({ navigation }: any) {
  const { activeDomain, can } = useSession();
  if (activeDomain !== 'admin' || !can('operations.read')) return <Page title="Access unavailable" />;
  return <RiskQueue navigation={navigation} />;
}

function RiskQueue({ navigation }: { navigation: any }) {
  const [filter, setFilter] = useState('All');
  const [limit, setLimit] = useState(15);
  const resource = useResource(internal, '/disputes');
  const rows: Data[] = (resource.data.disputes || []).slice().sort((a: Data, b: Data) =>
    Date.parse(b.dispute?.reportedAt) - Date.parse(a.dispute?.reportedAt));
  const visible = filter === 'All' ? rows : rows.filter(row => issueStatus(row.dispute.status) === filter);
  return <Page {...resource} title="Risk Management" subtitle="Review recorded disputes and their outcomes.">
    <GrowthBanner title="Booking risk" subtitle="Follow up on issues with ordinary service bookings." icon="shield-checkmark-outline" dark />
    <GrowthMetrics items={[
      { label: 'Under review', value: rows.filter(row => row.dispute.status === 'UNDER_REVIEW').length, icon: 'alert-circle-outline', color: '#a43342' },
      { label: 'Resolution proposed', value: rows.filter(row => row.dispute.status === 'RESOLUTION_PROPOSED').length, icon: 'clipboard-outline' },
      { label: 'Resolved', value: rows.filter(row => row.dispute.status === 'RESOLVED').length, icon: 'checkmark-circle-outline', color: '#187447' },
    ]} />
    <GrowthTabs options={options} active={filter} onChange={value => { setFilter(value); setLimit(15); }} />
    {visible.slice(0, limit).map(row => <GrowthRow key={`${row.bookingId}:${id(row.dispute)}`}
      title={human(row.dispute.issueType) || 'Booking dispute'}
      subtitle={[row.bookingReference, date(row.dispute.reportedAt)].filter(Boolean).join(' · ')}
      status={issueStatus(row.dispute.status)} icon="alert-circle-outline"
      onPress={() => navigation.navigate('GrowthRiskDetails', { bookingId: row.bookingId, disputeId: id(row.dispute) })} />)}
    {!visible.length && <Empty title="No disputes in this view" description="Reported booking issues appear here as they enter review." />}
    {visible.length > limit && <Button title="View more disputes" secondary onPress={() => setLimit(limit + 15)} />}
  </Page>;
}

export function GrowthRiskDetails({ navigation, route }: any) {
  const { activeDomain, can } = useSession();
  if (activeDomain !== 'admin' || !can('operations.read')) return <Page title="Access unavailable" />;
  return <RiskDetails navigation={navigation} bookingId={route.params.bookingId} disputeId={route.params.disputeId} />;
}

function RiskDetails({ navigation, bookingId, disputeId }: { navigation: any; bookingId: string; disputeId: string }) {
  const resource = useResource(internal, `/operations/bookings/${encodeURIComponent(bookingId)}`);
  const [tab, setTab] = useState('Overview');
  const booking = resource.data.booking;
  const dispute = booking?.disputes?.find((row: Data) => id(row) === disputeId);
  return <Page {...resource} title="Risk & Alert Details" subtitle={booking?.bookingReference}>
    {dispute ? <>
      <Card><Pill>{issueStatus(dispute.status)}</Pill><Txt bold size={19}>{human(dispute.issueType)}</Txt>
        <Txt>{dispute.description}</Txt><Txt muted size={12}>{human(dispute.reportedBy)} · {date(dispute.reportedAt)}</Txt></Card>
      <GrowthTabs options={['Overview', 'Evidence', 'Action log']} active={tab} onChange={setTab} />
      {tab === 'Overview' && <>
        <Card><Txt bold>Booking details</Txt>
          <Txt>{[booking.customerName, booking.vendorName, booking.serviceName].filter(Boolean).join(' · ')}</Txt>
          <Txt>Payment · {human(booking.paymentStatus)}</Txt>
          <Txt>Settlement · {human(booking.settlementStatus)}</Txt>
          <Txt>Booking value · {money(booking.totalAmount)}</Txt>
        </Card>
        {!!dispute.resolution?.decision && <Card><Txt bold>{human(dispute.resolution.decision)}</Txt><Txt>{dispute.resolution.notes}</Txt></Card>}
        <Button title="Open booking workspace" onPress={() => navigation.navigate('AdminRecord', { module: 'bookings', record: { _id: bookingId } })} />
      </>}
      {tab === 'Evidence' && <>
        {(dispute.evidence || []).map((row: Data, index: number) => <Card key={index}>
          <Txt bold>{human(row.actorType)} · {date(row.at)}</Txt>
          {!!row.note && <Txt>{row.note}</Txt>}
          {!!row.files?.length && <Txt muted>{row.files.length} attached files</Txt>}
        </Card>)}
        {!dispute.evidence?.length && <Txt muted>No evidence notes have been recorded.</Txt>}
      </>}
      {tab === 'Action log' && <>
        {[...(dispute.history || [])].reverse().map((row: Data, index: number) => <Card key={index}>
          <Txt bold>{human(row.action)} · {date(row.at)}</Txt><Txt>{row.reason}</Txt>
        </Card>)}
        {!dispute.history?.length && <Txt muted>No actions have been recorded.</Txt>}
      </>}
    </> : <Empty title="Dispute unavailable" description="Return to the queue to refresh the case." />}
  </Page>;
}
