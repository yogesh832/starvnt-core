import React, { useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { internal } from '../api/runtime';
import type { Data } from '../api/client';
import { useSession } from '../auth/Session';
import { GrowthBanner, GrowthFunnel, GrowthMetrics, GrowthRow, GrowthTabs } from '../GrowthDesign';
import { Button, Card, Choice, Empty, ErrorNotice, Field, Page, Pill, Txt, date, human, id, useAction, useResource } from '../ui';

const path = '/growth/prospects';
export const prospectDesign = {
  vendor: { title: 'Vendor Acquisition', detail: 'Vendor lead details', icon: 'storefront-outline', specialty: 'Service category', name: 'Business name' },
  venue: { title: 'Venue Acquisition', detail: 'Venue details', icon: 'business-outline', specialty: 'Venue type and capacity', name: 'Venue name' },
  corporate: { title: 'Corporate Partnership', detail: 'Corporate partner details', icon: 'briefcase-outline', specialty: 'Industry or opportunity', name: 'Company name' },
  promoter: { title: 'Promoter Network', detail: 'Promoter details', icon: 'megaphone-outline', specialty: 'Territory or audience', name: 'Promoter name' },
  creator: { title: 'Creator & Influencer Network', detail: 'Creator details', icon: 'videocam-outline', specialty: 'Content niche or social handle', name: 'Creator name' },
};
type ProspectType = keyof typeof prospectDesign;
const stages = ['NEW', 'CONTACTED', 'QUALIFIED', 'HANDED_OFF', 'CLOSED'];
const stageLabel = (stage: string) => stage === 'HANDED_OFF' ? 'Handed off' : human(stage);
const validType = (type: string): type is ProspectType => Object.hasOwn(prospectDesign, type);
const dueLabel = (value?: string) => value ? new Date(value).toLocaleString() : 'Not scheduled';

export function GrowthProspects({ route, navigation }: any) {
  const { can, activeDomain } = useSession();
  const type = route.params?.type;
  if (activeDomain !== 'admin' || !can('growth.read') || !validType(type)) return <Page title="Access unavailable" />;
  return <ProspectList key={type} type={type} navigation={navigation} editable={can('growth.manage')} />;
}

function ProspectList({ type, navigation, editable }: { type: ProspectType; navigation: any; editable: boolean }) {
  const { can } = useSession();
  const design = prospectDesign[type];
  const [view, setView] = useState('Prospects');
  const [stage, setStage] = useState('All');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const resource = useResource(internal, `${path}?type=${type}&q=${encodeURIComponent(search)}&stage=${stage === 'All' ? '' : stage}&page=${page}`);
  const counts = resource.data.counts || {};
  const rows: Data[] = resource.data.prospects || [];
  function applySearch() {
    setSearch(query.trim());
    setPage(0);
  }
  return <Page {...resource} title={design.title} subtitle="Review prospects, follow-ups and handoff.">
    <GrowthBanner title="Acquisition pipeline" subtitle="Track outreach from first contact to handoff." icon={design.icon} dark />
    <GrowthMetrics items={[
      { label: 'New', value: counts.NEW ?? 0, icon: 'people-outline' },
      { label: 'Contacted', value: counts.CONTACTED ?? 0, icon: 'call-outline' },
      { label: 'Qualified', value: counts.QUALIFIED ?? 0, icon: 'checkmark-circle-outline', color: '#187447' },
      { label: 'Handed off', value: counts.HANDED_OFF ?? 0, icon: 'arrow-forward-circle-outline', color: '#187447' },
    ]} />
    <GrowthTabs options={['Prospects', 'Pipeline']} active={view} onChange={setView} />
    {editable && <Button title="Add prospect" onPress={() => navigation.navigate('GrowthProspect', { type })} />}
    {view === 'Pipeline' ? <GrowthFunnel title="Distribution by current stage"
      items={stages.map(key => ({ label: stageLabel(key), value: counts[key] ?? 0 }))} /> : <>
      <Field label="Search prospects" placeholder="Name, city or specialty" value={query} onChangeText={setQuery}
        maxLength={140} returnKeyType="search" onSubmitEditing={applySearch} />
      <Button title="Search" secondary onPress={applySearch} />
      <Choice label="Prospect stage" value={stage} values={['All', ...stages]}
        labels={Object.fromEntries(stages.map(item => [item, stageLabel(item)]))} onChange={value => { setStage(value); setPage(0); }} />
      {rows.map(row => <GrowthRow key={id(row)} title={row.name} subtitle={[row.city, row.specialty].filter(Boolean).join(' · ')}
        status={stageLabel(row.stage)} icon={design.icon} onPress={() => navigation.navigate('GrowthProspect', { prospectId: id(row), type })} />)}
      {!rows.length && <Empty title="No matching prospects" description="Try a different search or add a new prospect." />}
      {page > 0 && <Button title="Previous page" secondary onPress={() => setPage(page - 1)} />}
      {resource.data.hasNext && <Button title="Next page" secondary onPress={() => setPage(page + 1)} />}
    </>}
    {(type === 'vendor' || type === 'venue') && can('vendors.read') && <GrowthRow
      title="Open registered vendors" icon="storefront-outline" subtitle="Check the Core directory for an existing account."
      onPress={() => navigation.navigate('AdminModule', { module: 'vendors' })} />}
  </Page>;
}

export function GrowthProspect({ route, navigation }: any) {
  const { can, activeDomain } = useSession();
  const { type, prospectId } = route.params || {};
  if (activeDomain !== 'admin' || !can('growth.read') || !validType(type) ||
    (!prospectId && !can('growth.manage'))) return <Page title="Access unavailable" />;
  const editable = can('growth.manage');
  return prospectId ? <ProspectDetails key={prospectId} type={type} prospectId={prospectId} navigation={navigation} editable={editable} /> :
    <Page title="Add prospect" subtitle={prospectDesign[type].title}>
      <ProspectForm type={type} navigation={navigation} />
    </Page>;
}

function ProspectDetails({ type, prospectId, navigation, editable }: {
  type: ProspectType; prospectId: string; navigation: any; editable: boolean;
}) {
  const design = prospectDesign[type];
  const resource = useResource(internal, `${path}/${encodeURIComponent(prospectId)}`);
  const [tab, setTab] = useState('Overview');
  const record = resource.data.prospect;
  return <Page {...resource} title={design.detail} subtitle={record?.name}>
    {record && <>
      <Card><Pill>{stageLabel(record.stage)}</Pill><Txt bold size={20}>{record.name}</Txt>
        <Txt muted>{[record.city, record.specialty].filter(Boolean).join(' · ')}</Txt></Card>
      <GrowthTabs options={editable ? ['Overview', 'Activity', 'Update'] : ['Overview', 'Activity']} active={tab} onChange={setTab} />
      {tab === 'Overview' && <Card><Txt bold>Prospect information</Txt>
        {!!record.contact && <Txt>Business contact · {record.contact}</Txt>}
        {!!record.email && <Txt>Business email · {record.email}</Txt>}
        {!!record.source && <Txt>Acquisition source · {record.source}</Txt>}
        <Txt>Follow-up · {dueLabel(record.nextFollowUpAt)}</Txt>
        {!!record.notes && <Txt>{record.notes}</Txt>}
      </Card>}
      {tab === 'Activity' && [...(record.history || [])].reverse().map((row: Data, index) => <Card key={index}>
        <Txt bold>{stageLabel(row.stage)} · {date(row.at)}</Txt>
        <Txt>{row.reason}</Txt>
      </Card>)}
      {tab === 'Update' && editable && <ProspectForm key={record.revision} type={record.type} navigation={navigation}
        record={record} nextStages={resource.data.nextStages} onSaved={async () => { await resource.refresh(); setTab('Overview'); }} />}
    </>}
  </Page>;
}

function ProspectForm({ type, navigation, record, nextStages = [], onSaved }: {
  type: ProspectType; navigation: any; record?: Data; nextStages?: string[]; onSaved?: () => Promise<void>;
}) {
  const design = prospectDesign[type];
  const fields = [
    ['name', design.name, 140], ['city', 'City', 100], ['specialty', design.specialty, 160],
    ['contact', 'Business contact', 140], ['email', 'Business email', 254], ['source', 'Acquisition source', 140],
    ['nextFollowUpAt', 'Next follow-up timestamp with timezone', 40], ['notes', 'Prospect notes', 1500],
  ] as const;
  const [form, setForm] = useState(() => Object.fromEntries(fields.map(([key]) => [key, String(record?.[key] || '')])));
  const [stage, setStage] = useState(record?.stage || 'NEW');
  const [reason, setReason] = useState('');
  const intent = useRef({ fingerprint: '', key: '' });
  const action = useAction();
  function save() {
    void action.run(async () => {
      const body = record ? { ...form, stage, reason, revision: record.revision } : { ...form, type };
      const fingerprint = JSON.stringify(body);
      if (intent.current.fingerprint !== fingerprint) intent.current = { fingerprint, key: Crypto.randomUUID() };
      await internal.call(record ? `${path}/${id(record)}` : path, record ? 'PUT' : 'POST', { ...body, idempotencyKey: intent.current.key });
      if (onSaved) await onSaved();
      else navigation.goBack();
    });
  }
  return <Card>
    {fields.map(([key, label, limit]) => <Field key={key} label={label} value={form[key]} maxLength={limit}
      placeholder={key === 'nextFollowUpAt' ? '2026-12-15T10:30+05:30' : undefined}
      multiline={key === 'notes'} keyboardType={key === 'email' ? 'email-address' : 'default'}
      editable={!action.busy} onChangeText={value => setForm(current => ({ ...current, [key]: value }))} />)}
    {!!record && <>
      <Choice label="Prospect stage" value={stage} values={[record.stage, ...nextStages]}
        labels={Object.fromEntries(stages.map(value => [value, stageLabel(value)]))} onChange={setStage} />
      {stage === 'HANDED_OFF' && <Txt muted size={12}>Record who received the handoff. Use Core onboarding for vendor verification and activation.</Txt>}
      <Field label="Reason for this change" value={reason} maxLength={500} onChangeText={setReason} editable={!action.busy} />
    </>}
    <ErrorNotice message={action.error} />
    <Button title={record ? 'Save changes' : 'Save prospect'} busy={action.busy} disabled={!form.name.trim() || !form.city.trim() ||
      (!!record && !reason.trim())} onPress={save} />
  </Card>;
}
