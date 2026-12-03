import React, { useState } from 'react';
import { external } from '../api/runtime';
import type { Data } from '../api/client';
import { useSession } from '../auth/Session';
import { GrowthBanner, GrowthMetrics, GrowthRow, GrowthTabs } from '../GrowthDesign';
import { GrowthThemeBoundary } from '../Theme';
import { Button, Card, Empty, Field, Page, Pill, Txt, date, human, useResource } from '../ui';

const directory = '/vendor/customer-directory';

export function VendorAudience({ navigation, route }: any) {
  const { activeDomain, user } = useSession();
  if (activeDomain !== 'external' || user?.accountType !== 'VENDOR') return null;
  return <GrowthThemeBoundary enabled>
    {route.name === 'VendorAudienceMember' ?
      <AudienceMember recordKey={route.params.recordKey} navigation={navigation} /> :
      <AudienceList navigation={navigation} />}
  </GrowthThemeBoundary>;
}

function AudienceList({ navigation }: { navigation: any }) {
  const resource = useResource(external, directory);
  const [view, setView] = useState('All');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(20);
  const rows: Data[] = resource.data.customers || [];
  const eligible = rows.filter(row => row.campaignEligible);
  const repeated = rows.filter(row => row.repeatCustomer === true);
  const visible = (view === 'Opted in' ? eligible : view === 'Repeat' ? repeated : rows)
    .filter(row => String(row.name || '').toLowerCase().includes(query.trim().toLowerCase()));
  return <Page {...resource} title="Audience Management" subtitle="Review your booking relationships and in-app permission.">
    <GrowthBanner title="Customer audience" subtitle="See which customers can receive your in-app campaigns." icon="people-outline" dark />
    <GrowthMetrics items={[
      { label: 'Saved relationships', value: rows.length, icon: 'people-outline' },
      { label: 'Opted in to campaigns', value: eligible.length, icon: 'checkmark-circle-outline', color: '#187447' },
      { label: 'Verified repeat customers', value: resource.data.coreTruncated ? `${repeated.length} found` : repeated.length, icon: 'repeat-outline' },
    ]} />
    {resource.data.truncated && <Txt muted size={12}>Showing relationships from the latest {resource.data.limitPerSource} bookings per source.</Txt>}
    <GrowthTabs options={['All', 'Opted in', 'Repeat']} active={view} onChange={value => { setView(value); setLimit(20); }} />
    <Field label="Find a customer" value={query} onChangeText={value => { setQuery(value); setLimit(20); }} />
    {visible.slice(0, limit).map(row => <GrowthRow key={row.key} title={row.name} icon="person-outline"
      subtitle={row.customerId ? 'Customer account' : 'Private booking relationship'}
      status={row.campaignEligible ? 'Opted in' : 'Unavailable'}
      onPress={() => navigation.navigate('VendorAudienceMember', { recordKey: row.key })} />)}
    {!visible.length && <Empty title="No customers in this view" description="Try another audience filter or search." />}
    {limit < visible.length && <Button title="View more customers" secondary onPress={() => setLimit(limit + 20)} />}
    <GrowthRow title="Open in-app campaigns" icon="megaphone-outline" onPress={() => navigation.navigate('VendorCampaigns')} />
  </Page>;
}

function AudienceMember({ recordKey, navigation }: { recordKey: string; navigation: any }) {
  const resource = useResource(external, directory);
  const row = resource.data.customers?.find((entry: Data) => entry.key === recordKey);
  return <Page {...resource} title="Audience Details" subtitle={row?.name}>
    {row ? <>
      <Card>
        <Pill>{row.campaignEligible ? 'Opted in' : 'Campaign permission unavailable'}</Pill>
        <Txt bold size={20}>{row.name}</Txt>
        <Txt muted>{row.customerId ? 'Customer account' : 'Private booking relationship'}</Txt>
        <Txt>{row.repeatCustomer === true ? 'Verified repeat customer' : row.repeatCustomer === null ? 'Repeat status pending coverage' : 'Saved customer relationship'}</Txt>
      </Card>
      <Txt bold>Booking history</Txt>
      {(row.bookings || []).map((booking: Data) => <Card key={`${booking.source}:${booking.booking}`}>
        <Txt bold>{booking.service || 'Private service booking'}</Txt>
        <Txt muted>{date(booking.date)} · {human(booking.status)}</Txt>
      </Card>)}
      {row.campaignEligible && <GrowthRow title="Open in-app campaigns" icon="megaphone-outline"
        subtitle="Delivery rechecks each customer’s permission." onPress={() => navigation.navigate('VendorCampaigns')} />}
    </> : <Empty title="Customer relationship unavailable" description="Return to the directory to refresh the list." />}
  </Page>;
}
