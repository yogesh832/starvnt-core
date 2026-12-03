import React, { useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { external } from '../api/runtime';
import type { Data } from '../api/client';
import { useSession } from '../auth/Session';
import { GrowthBanner, GrowthMetrics, GrowthRow, GrowthTabs } from '../GrowthDesign';
import { GrowthThemeBoundary } from '../Theme';
import { Button, Card, Empty, ErrorNotice, Field, Page, Pill, Txt, confirm, date, human, id, useAction, useResource } from '../ui';

const campaignsPath = '/vendor/growth/campaigns';

export function VendorCampaigns({ navigation }: any) {
  const { activeDomain, user } = useSession();
  if (activeDomain !== 'external' || user?.accountType !== 'VENDOR') return null;
  return <GrowthThemeBoundary enabled><CampaignList navigation={navigation} /></GrowthThemeBoundary>;
}

function CampaignList({ navigation }: { navigation: any }) {
  const source = useResource(external, '/vendor/growth');
  const [filter, setFilter] = useState('All');
  const campaigns: Data[] = source.data.campaigns || [];
  const rows = campaigns.filter(row => filter === 'All' || human(row.state) === filter);
  return <Page {...source} title="Campaign Management" subtitle="Send in-app updates to customers who have opted in.">
    <GrowthBanner title="In-app campaigns" subtitle="Draft, publish and track customer messages." icon="megaphone-outline" dark />
    <GrowthMetrics items={[
      { label: 'Campaigns loaded', value: campaigns.length, icon: 'megaphone-outline' },
      { label: 'Customers opted in', value: source.data.optedInCustomers ?? '—', icon: 'people-outline', color: '#187447' },
      { label: 'Usefulness responses', value: source.data.campaignUsefulness?.responses ?? '—', icon: 'chatbubble-ellipses-outline' },
      { label: 'Rated helpful', value: source.data.campaignUsefulness?.helpful ?? '—', icon: 'thumbs-up-outline', color: '#187447' },
    ]} />
    {source.data.directoryTruncated && <Txt muted size={12}>Audience counts cover the current directory window.</Txt>}
    <GrowthRow title="Review audience" icon="people-outline" onPress={() => navigation.navigate('VendorAudience')} />
    <Button title="New campaign" onPress={() => navigation.navigate('VendorCampaign', {})} />
    <GrowthTabs options={['All', 'Draft', 'Published', 'Stopped']} active={filter} onChange={setFilter} />
    {rows.map(row => <GrowthRow key={id(row)} title={row.title} subtitle={date(row.updatedAt)}
      icon="megaphone-outline" status={human(row.state)} onPress={() => navigation.navigate('VendorCampaign', { campaign: row })} />)}
    {!rows.length && <Empty title="No campaigns in this view" description="Create a draft to start a customer campaign." />}
  </Page>;
}

export function VendorCampaign({ navigation, route }: any) {
  const { activeDomain, user } = useSession();
  if (activeDomain !== 'external' || user?.accountType !== 'VENDOR') return null;
  return <GrowthThemeBoundary enabled><CampaignDetails navigation={navigation} initial={route.params?.campaign} /></GrowthThemeBoundary>;
}

function CampaignDetails({ initial, navigation }: { initial?: Data; navigation: any }) {
  const [campaign, setCampaign] = useState(initial);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [result, setResult] = useState<Data>();
  const action = useAction();
  const draftIntent = useRef({ fingerprint: '', key: '' });
  const [publishKey] = useState(Crypto.randomUUID);
  return <Page title={campaign ? 'Campaign details' : 'New campaign'} subtitle="Vendor in-app marketing">
    <ErrorNotice message={action.error} />
    {campaign ? <>
      <Card><Pill>{human(campaign.state)}</Pill><Txt bold size={20}>{campaign.title}</Txt><Txt>{campaign.body}</Txt></Card>
      <Card><Txt bold>Audience</Txt>
        <Txt muted>Eligible customers have a saved relationship and explicit permission for your in-app marketing. The service checks consent again before delivery.</Txt>
      </Card>
      <GrowthRow title="Review audience" icon="people-outline" onPress={() => navigation.navigate('VendorAudience')} />
      {result && <GrowthMetrics items={[
        { label: 'Delivered', value: result.delivered, icon: 'checkmark-circle-outline' },
        { label: 'Skipped', value: result.skipped, icon: 'remove-circle-outline' },
      ]} />}
      {result?.truncatedAudience && <Txt muted size={12}>Delivery was limited to the current directory window.</Txt>}
      {campaign.state !== 'STOPPED' && <>
        <Button title={campaign.state === 'DRAFT' ? 'Publish campaign' : 'Retry pending delivery'} busy={action.busy}
          onPress={() => confirm('Send campaign?', 'This sends your message to eligible customers who have opted in.', () => void action.run(async () => {
            const delivery = await external.call(`${campaignsPath}/${id(campaign)}/publish`, 'POST', { revision: campaign.revision, idempotencyKey: publishKey });
            setCampaign(delivery.campaign);
            setResult(delivery);
          }))} />
        <Button title="Stop campaign" secondary busy={action.busy}
          onPress={() => confirm('Stop campaign?', 'Stopping prevents further delivery. Customers can still see messages that were already delivered.', () => void action.run(async () => {
            const updated = await external.call(`${campaignsPath}/${id(campaign)}/stop`, 'POST', { revision: campaign.revision });
            setCampaign(updated.campaign);
          }))} />
      </>}
    </> : <Card>
      <Field label="Campaign title" value={title} onChangeText={setTitle} maxLength={140} editable={!action.busy} />
      <Field label="Campaign message" value={body} onChangeText={setBody} maxLength={500} multiline editable={!action.busy} />
      <Button title="Save campaign draft" disabled={!title.trim() || !body.trim()} busy={action.busy} onPress={() => void action.run(async () => {
        const payload = { title: title.trim(), body: body.trim() };
        const fingerprint = JSON.stringify(payload);
        if (draftIntent.current.fingerprint !== fingerprint) draftIntent.current = { fingerprint, key: Crypto.randomUUID() };
        await external.call(campaignsPath, 'POST', { ...payload, idempotencyKey: draftIntent.current.key });
        navigation.goBack();
      })} />
    </Card>}
  </Page>;
}
