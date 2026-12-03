import React, { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { internal } from '../api/runtime';
import type { Data } from '../api/client';
import { useSession } from '../auth/Session';
import { GrowthBanner, GrowthFunnel, GrowthMetrics, GrowthRow, GrowthTabs } from '../GrowthDesign';
import { Button, Card, Choice, Empty, ErrorNotice, Field, Page, Pill, Txt, date, human, id, money, useAction, useResource } from '../ui';

const stages = ['NEW', 'QUALIFIED', 'SOURCING', 'QUOTED', 'CONVERTED', 'LOST'];
const nextStages: Record<string, string[]> = {
  NEW: ['QUALIFIED', 'LOST'], QUALIFIED: ['SOURCING', 'LOST'], SOURCING: ['QUOTED', 'LOST'],
  QUOTED: ['CONVERTED', 'LOST'],
};
const stageOf = (lead: Data) => lead.crm?.stage || 'NEW';
const leadTitle = (lead: Data) => lead.eventDetails?.title || human(lead.eventDetails?.eventType) || human(lead.category);
const crmTitles: Record<string, string> = {
  Acquisition: 'Customer Acquisition', Quotes: 'Quotation & Conversion Tracking',
  Matching: 'Vendor Demand-Supply Matching',
};

export function GrowthLeads({ navigation }: any) {
  const session = useSession();
  if (session.activeDomain !== 'admin' || !session.can('leads.read')) return <Page title="Access unavailable" />;
  return <RevenueCrm navigation={navigation} initialView="Pipeline" />;
}

export function RevenueCrm({ navigation, initialView = 'Pipeline' }: {
  navigation: any; initialView?: string;
}) {
  const fixed = ['Quotes', 'Matching'].includes(initialView);
  const [view, setView] = useState(initialView);
  const [search, setSearch] = useState('');
  const [stage, setStage] = useState('All');
  const [period, setPeriod] = useState('30 days');
  const source = useResource(internal, '/crm');
  const report = useResource(internal, `/crm/report?days=${period.split(' ')[0]}`, 0, view === 'Analytics');
  const leads: Data[] = source.data.leads || [];
  const query = search.trim().toLowerCase();
  const filtered = leads.filter(row => (stage === 'All' || stage === stageOf(row)) &&
    (!query || [leadTitle(row), row.category, row.eventDetails?.city, id(row)].some(value => String(value || '').toLowerCase().includes(query))));
  const tasks = filtered.flatMap(lead => (lead.followUps || [])
    .filter((task: Data) => task.status !== 'COMPLETED').map((task: Data) => ({ lead, task })))
    .sort((a, b) => Date.parse(a.task.dueDate) - Date.parse(b.task.dueDate));
  const open = (lead: Data, tab = 'Overview') => navigation.navigate('GrowthLead', { leadId: id(lead), tab });
  const rows = (records: Data[], tab?: string) => records.map(lead => <GrowthRow key={id(lead)} title={leadTitle(lead)}
    subtitle={[human(lead.category), lead.eventDetails?.city].filter(Boolean).join(' · ')} icon="person-outline"
    status={human(stageOf(lead))} onPress={() => open(lead, tab)} />);

  return <Page {...source} title={crmTitles[initialView] || 'Lead Pipeline'}
    subtitle={initialView === 'Quotes' ? 'Review ordinary service quotes and linked bookings.' :
      initialView === 'Matching' ? 'Find eligible service options for an event requirement.' : 'Qualify, assign and follow up on customer event requirements.'}>
    {fixed && <GrowthBanner title={view === 'Quotes' ? 'Track conversion' : 'Find vendor options'}
      subtitle={view === 'Quotes' ? 'Open a lead to see its linked quotes and bookings.' : 'Open a lead to review the requirement and eligible vendor services.'}
      icon={view === 'Quotes' ? 'document-text-outline' : 'layers-outline'} dark />}
    {!fixed && <>
      <GrowthMetrics items={[
        { label: 'Leads loaded', value: leads.length, icon: 'people-outline' },
        { label: 'Qualified stage', value: leads.filter(row => stageOf(row) === 'QUALIFIED').length, icon: 'checkmark-circle-outline', color: '#187447' },
        { label: 'Quoted stage', value: leads.filter(row => stageOf(row) === 'QUOTED').length, icon: 'document-text-outline' },
        { label: 'Converted stage', value: leads.filter(row => stageOf(row) === 'CONVERTED').length, icon: 'calendar-outline', color: '#187447' },
      ]} />
      <GrowthTabs options={[initialView === 'Acquisition' ? 'Acquisition' : 'List', 'Pipeline', 'Tasks', 'Analytics']}
        active={view} onChange={setView} />
    </>}
    {view === 'Analytics' ? <>
      <GrowthTabs options={['7 days', '30 days', '90 days']} active={period} onChange={setPeriod} />
      <CrmReport resource={report} />
    </> : <>
      <Field label="Search leads" placeholder="Event, service, city or lead ID" value={search} onChangeText={setSearch} />
      <Choice label="Pipeline stage" value={stage} values={['All', ...stages]}
        labels={Object.fromEntries(stages.map(value => [value, human(value)]))} onChange={setStage} />
      {source.data.truncated && <Txt size={12} muted>Search and stage counts cover the 100 most recently updated leads.</Txt>}
      {view === 'Pipeline' && <>
        <Txt bold>Pipeline board</Txt>
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
          {stages.filter(key => stage === 'All' || stage === key).map(key => {
            const records = filtered.filter(lead => stageOf(lead) === key);
            return <View key={key} style={{ width: 226, gap: 7 }}>
              <Card><Txt bold>{human(key)} · {records.length}</Txt></Card>
              {rows(records.slice(0, 3))}
              {records.length > 3 && <Button title={`View all ${records.length}`} secondary onPress={() => { setStage(key); setView(initialView === 'Acquisition' ? 'Acquisition' : 'List'); }} />}
            </View>;
          })}
        </ScrollView>
        <GrowthFunnel title="Pipeline stage distribution" items={stages.map(key => ({
          label: human(key), value: filtered.filter(lead => stageOf(lead) === key).length,
        }))} />
      </>}
      {view === 'Tasks' ? <>
        <Txt bold>Upcoming and overdue follow-ups</Txt>
        {tasks.map(({ task, lead }) => <GrowthRow key={id(task)} title={task.title}
          subtitle={`${leadTitle(lead)} · ${new Date(task.dueDate).toLocaleString()}`}
          status={human(task.status)} icon="time-outline" onPress={() => open(lead, 'Activity')} />)}
        {!tasks.length && <Empty title="No open follow-ups" description="Follow-ups scheduled on a lead appear here." />}
      </> : view !== 'Pipeline' && <>
        <Txt bold>Leads · {filtered.length}</Txt>
        {rows(filtered, view === 'Quotes' ? 'Quotes' : view === 'Matching' ? 'Matching' : 'Overview')}
        {!filtered.length && <Empty title="No matching leads" description="Adjust the search or stage filter." />}
      </>}
    </>}
  </Page>;
}

function CrmReport({ resource }: { resource: ReturnType<typeof useResource> }) {
  const { data } = resource;
  if (resource.loading) return <Txt muted>Loading lead report…</Txt>;
  if (resource.error) return <ErrorNotice message={resource.error} retry={resource.refresh} />;
  if (!data.available) return <Empty title="Report unavailable" description="A shorter reporting period may fit the report limit." />;
  return <>
    <GrowthFunnel title="Lead cohort and verified conversions" items={[
      { label: 'Leads', value: data.denominator }, { label: 'Converted', value: data.convertedLeads },
    ]} />
    <GrowthMetrics items={[
      { label: 'Verified collections', value: money(data.verifiedCollections), icon: 'card-outline' },
      { label: 'Contracted booking value', value: money(data.contractedValue), icon: 'calendar-outline' },
      { label: 'Refunds', value: money(data.refunds), icon: 'return-down-back-outline' },
      { label: 'Settlement releases', value: money(data.settlementReleases), icon: 'wallet-outline' },
      { label: 'Staff-reported lead value', value: money(data.reportedLeadValue), icon: 'clipboard-outline' },
      { label: 'Contracted platform fees', value: money(data.contractedPlatformFees), icon: 'receipt-outline' },
    ]} />
    <Txt muted size={12}>{data.definitions}</Txt>
  </>;
}

export function GrowthLead({ navigation, route }: any) {
  const session = useSession();
  if (session.activeDomain !== 'admin' || !session.can('leads.read')) return <Page title="Access unavailable" />;
  return <LeadWorkspace key={route.params.leadId} leadId={route.params.leadId} initialTab={route.params.tab} navigation={navigation} />;
}

function LeadWorkspace({ leadId, initialTab, navigation }: { leadId: string; initialTab?: string; navigation: any }) {
  const path = `/crm/${encodeURIComponent(leadId)}`;
  const resource = useResource(internal, `${path}?view=workspace`);
  const lead = resource.data.lead;
  return <Page {...resource} title="Lead details" subtitle={lead ? leadTitle(lead) : undefined}>
    {lead && <LeadSections data={resource.data} path={path} initialTab={initialTab} navigation={navigation} refresh={resource.refresh} />}
  </Page>;
}

function LeadSections({ data, path, initialTab, navigation, refresh }: {
  data: Data; path: string; initialTab?: string; navigation: any; refresh: () => Promise<void>;
}) {
  const { can } = useSession();
  const action = useAction();
  const sourcing = useAction();
  const intents = useRef(new Map<string, string>());
  const [tab, setTab] = useState(initialTab || 'Overview');
  const [notes, setNotes] = useState('');
  const [followUp, setFollowUp] = useState({ title: '', dueDate: '' });
  const [options, setOptions] = useState<Data[] | null>(null);
  const lead = data.lead;
  const stage = stageOf(lead);
  const event = lead.eventDetails || {};
  const canWrite = can('leads.update');
  const budget = event.budgetMin != null && event.budgetMax != null ?
    `${money(event.budgetMin)} – ${money(event.budgetMax)}` : event.budget == null ? 'Pending' : money(event.budget);

  function command(endpoint: string, body: Data, done?: () => void) {
    void action.run(async () => {
      const fingerprint = JSON.stringify([endpoint, body]);
      const key = intents.current.get(fingerprint) || Crypto.randomUUID();
      intents.current.set(fingerprint, key);
      await internal.call(endpoint, 'POST', { ...body, idempotencyKey: key });
      intents.current.delete(fingerprint);
      done?.();
      await refresh();
    });
  }

  return <>
    <Card><Txt bold size={18}>{human(lead.category)}</Txt><Pill>{human(stage)}</Pill>
      <Txt muted size={12}>Lead {id(lead)}</Txt></Card>
    <GrowthTabs options={['Overview', 'Activity', 'Quotes', 'Matching']} active={tab} onChange={setTab} />
    <ErrorNotice message={action.error} />
    {tab === 'Overview' && <>
      <Txt bold>Event requirements</Txt>
      <GrowthMetrics items={[
        { label: 'Event type', value: human(event.eventType) || 'Pending', icon: 'sparkles-outline' },
        { label: 'Event date', value: date(event.eventDate) || 'Pending', icon: 'calendar-outline' },
        { label: 'Event city', value: event.city || 'Pending', icon: 'location-outline' },
        { label: 'Guest count', value: event.guestCount ?? 'Pending', icon: 'people-outline' },
      ]} />
      <Card>
        <Txt bold>Requirement and source</Txt>
        <Txt>Budget · {budget}</Txt>
        <Txt>Requirement source · {human(lead.source) || 'Unrecorded'}</Txt>
        {!!lead.specialRequirements && <Txt>{lead.specialRequirements}</Txt>}
      </Card>
      <PipelineEditor key={`${id(lead)}:${lead.__v}`} lead={lead} owners={data.owners || []}
        assign={can('leads.assign')} writable={canWrite} busy={action.busy}
        save={body => command(path, body)} />
    </>}
    {tab === 'Activity' && <>
      {canWrite && <Card>
        <Txt bold>Next follow-up</Txt>
        <Field label="Follow-up action" value={followUp.title} onChangeText={title => setFollowUp(value => ({ ...value, title }))} maxLength={200} />
        <Field label="Due date and time (ISO with timezone)" value={followUp.dueDate} onChangeText={dueDate => setFollowUp(value => ({ ...value, dueDate }))}
          placeholder="2026-12-15T10:30+05:30" autoCapitalize="none" />
        <Field label="Follow-up notes or outcome" value={notes} onChangeText={setNotes} multiline maxLength={2000} />
        <Button title="Schedule follow-up" busy={action.busy} disabled={!followUp.title.trim() ||
          !Number.isFinite(Date.parse(followUp.dueDate)) || !/(Z|[+-]\d{2}:?\d{2})$/i.test(followUp.dueDate)}
          onPress={() => command(`${path}/followups`, { ...followUp, notes }, () => { setFollowUp({ title: '', dueDate: '' }); setNotes(''); })} />
      </Card>}
      {(lead.followUps || []).map((row: Data) => <Card key={id(row)}>
        <Txt bold>{row.title}</Txt>
        <Txt muted>{new Date(row.dueDate).toLocaleString()} · {human(row.status)}</Txt>
        {!!row.description && <Txt>{row.description}</Txt>}
        {canWrite && row.status !== 'COMPLETED' && <Button title="Record follow-up outcome" busy={action.busy}
          disabled={!notes.trim()} secondary onPress={() => command(`/crm/followups/${id(row)}/complete`, { notes }, () => setNotes(''))} />}
      </Card>)}
      <Card><Txt bold>Pipeline history</Txt>
        {[...(lead.crm?.history || [])].reverse().map((row: Data) => <View key={row.key}>
          <Txt bold size={13}>{human(row.from)} → {human(row.to)} · {date(row.at)}</Txt><Txt size={13}>{row.notes}</Txt>
        </View>)}
        {!lead.crm?.history?.length && <Txt muted>No pipeline changes recorded.</Txt>}
      </Card>
    </>}
    {tab === 'Quotes' && <>
      <GrowthMetrics items={[
        { label: 'Vendor enquiries', value: data.opportunityCount ?? data.opportunities?.length ?? 0, icon: 'mail-outline' },
        { label: 'Linked quotes', value: data.quotes?.length ?? 0, icon: 'document-text-outline' },
        { label: 'Linked bookings', value: data.bookings?.length ?? 0, icon: 'calendar-outline' },
      ]} />
      <Txt bold>Quote comparison</Txt>
      {(data.quotes || []).map((quote: Data) => <Card key={id(quote)}>
        <Txt bold>{quote.serviceName || quote.quoteReference}</Txt>
        <Txt muted size={13}>{quote.quoteReference} · {human(quote.status)}</Txt>
        <Txt>{money(quote.totalAmount ?? quote.pricingBreakdown?.totalAmount)} · {quote.versionCount ?? quote.commercialVersions?.length ?? 0} stored versions</Txt>
      </Card>)}
      {!data.quotes?.length && <Txt muted>No quotes linked to this lead.</Txt>}
      <Txt bold>Booking and payment evidence</Txt>
      {(data.bookings || []).map((booking: Data) => {
        const title = booking.bookingReference || booking.serviceName || 'Booking';
        const subtitle = `${human(booking.bookingStatus)} · ${human(booking.paymentStatus)} · ${money(booking.totalAmount)}`;
        return can('bookings.read') || can('operations.read') ?
          <GrowthRow key={id(booking)} title={title} subtitle={subtitle} icon="calendar-outline"
            onPress={() => navigation.navigate('AdminRecord', { module: 'bookings', record: booking })} /> :
          <Card key={id(booking)}><Txt bold>{title}</Txt><Txt>{subtitle}</Txt></Card>;
      })}
      {!data.bookings?.length && <Txt muted>No bookings linked to this lead.</Txt>}
    </>}
    {tab === 'Matching' && <>
      <Card><Txt bold>Eligible service options</Txt>
        <Txt muted>Matches use the event date, guest count, location and service category.</Txt>
        <Button title="Find eligible services" secondary busy={sourcing.busy} onPress={() => void sourcing.run(async () => {
          setOptions(null);
          setOptions((await internal.call(`${path}/options`)).options || []);
        })} />
      </Card>
      <ErrorNotice message={sourcing.error} />
      {options?.map(option => <Card key={option.id}><Txt bold>{option.vendorName}</Txt>
        <Txt>{option.packageName} · {option.price == null ? 'Price pending' : `${money(option.price)} estimate`}</Txt>
        {canWrite && <Button title="Request vendor quote" busy={action.busy}
          disabled={!lead.crm?.owner || !['QUALIFIED', 'SOURCING', 'QUOTED'].includes(stage)} secondary
          onPress={() => command(`${path}/source`, { optionId: option.id }, () => setTab('Quotes'))} />}
      </Card>)}
      {options?.length === 0 && <Empty title="No eligible services found" description="Review the event requirements and service area." />}
      {canWrite && (!lead.crm?.owner || stage === 'NEW') && <Txt size={13} muted>Assign and qualify the lead before requesting a vendor quote.</Txt>}
    </>}
  </>;
}

function PipelineEditor({ lead, owners, assign, writable, busy, save }: {
  lead: Data; owners: Data[]; assign: boolean; writable: boolean; busy: boolean; save: (data: Data) => void;
}) {
  const current = stageOf(lead);
  const [stage, setStage] = useState(current);
  const [owner, setOwner] = useState(lead.crm?.owner || '');
  const [value, setValue] = useState(String(lead.crm?.reportedValue ?? ''));
  const [notes, setNotes] = useState('');
  const [lostReason, setLostReason] = useState(lead.crm?.lostReason || '');
  const ownerIds = [...new Set([owner, lead.crm?.owner, ...owners.map(id)].filter(Boolean))] as string[];
  return <Card><Txt bold>Pipeline status</Txt>
    <Txt muted size={13}>{human(current)} · {lead.crm?.owner ? 'Owner assigned' : 'Unassigned'}</Txt>
    {writable && <>
      {assign && <Choice label="Sales owner" value={owner} values={owner ? ownerIds : ['', ...ownerIds]}
        labels={{ '': 'Choose an owner', ...Object.fromEntries(owners.map(row => [id(row), row.fullName || row.email])) }} onChange={setOwner} />}
      <Choice label="Pipeline stage" value={stage} values={[current, ...(nextStages[current] || [])]}
        labels={Object.fromEntries(stages.map(key => [key, human(key)]))} onChange={setStage} />
      <Field label="Reported lead value" value={value} onChangeText={setValue} editable={!busy} keyboardType="decimal-pad" />
      <Field label="Activity notes" value={notes} onChangeText={setNotes} editable={!busy} multiline />
      {stage === 'LOST' && <Field label="Lost or declined reason" value={lostReason} editable={!busy} onChangeText={setLostReason} />}
      <Button title="Save pipeline activity" busy={busy}
        disabled={!notes.trim() || (stage === 'LOST' && !lostReason.trim()) || (stage !== 'NEW' && !owner) ||
          (!!value.trim() && (!Number.isFinite(Number(value)) || Number(value) < 0))}
        onPress={() => save({ ...(assign && owner ? { owner } : {}), stage,
          ...(value.trim() ? { reportedValue: Number(value) } : {}), notes, lostReason, expectedVersion: lead.__v })} />
    </>}
  </Card>;
}
