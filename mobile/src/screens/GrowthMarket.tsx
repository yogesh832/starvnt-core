import React, { useState } from 'react';
import { internal } from '../api/runtime';
import type { Data } from '../api/client';
import { useSession } from '../auth/Session';
import { GrowthBanner, GrowthFunnel, GrowthMetrics, GrowthRow, GrowthTabs } from '../GrowthDesign';
import { Card, Empty, Field, Page, Txt, date, human, useResource } from '../ui';

const locationName = (key: string) => human(key) || 'Location unspecified';
const useMarket = (period: string) => useResource(internal, `/crm/market?days=${period.split(' ')[0]}`);

export function GrowthMarket({ navigation, route }: any) {
  const { activeDomain, can } = useSession();
  if (activeDomain !== 'admin' || !can('vendors.read') || !can('leads.read')) return <Page title="Access unavailable" />;
  if (route.name === 'GrowthMarketLocation') return <MarketLocation period={route.params.period} location={route.params.location} />;
  return <MarketLocations navigation={navigation} />;
}

function MarketLocations({ navigation }: { navigation: any }) {
  const [period, setPeriod] = useState('30 days');
  const [query, setQuery] = useState('');
  const resource = useMarket(period);
  const data = resource.data;
  const rows: Data[] = data.locations || [];
  const visible = rows.filter(row => locationName(row.key).toLowerCase().includes(query.trim().toLowerCase()));
  const top = rows.filter(row => row.key && row.leads > 0).slice(0, 5);
  return <Page {...resource} title="Market & Location Intelligence" subtitle="Explore recorded demand and active vendor locations.">
    <GrowthBanner title="Demand by location" subtitle="Review where customers and businesses operate." icon="location-outline" dark />
    <GrowthTabs options={['7 days', '30 days', '90 days']} active={period} onChange={setPeriod} />
    {data.locations && <GrowthMetrics items={[
      { label: 'Event requirements in period', value: data.totalLeads, icon: 'people-outline' },
      { label: 'Commercially active vendors now', value: data.totalVendors, icon: 'storefront-outline', color: '#187447' },
    ]} />}
    {!!data.leadScope && <Txt muted size={12}>{data.leadScope} · {date(data.start)} to {date(data.end)}</Txt>}
    {top.length > 0 && <GrowthFunnel title="Top locations by recorded requirements"
      items={top.map(row => ({ label: locationName(row.key), value: row.leads }))} />}
    <Field label="Search locations" value={query} onChangeText={setQuery} />
    {Number(data.totalLocations) > rows.length && <Txt muted size={12}>Search covers the top 100 locations in this period.</Txt>}
    {visible.map(row => <GrowthRow key={row.key} title={locationName(row.key)} icon="location-outline"
      subtitle={`${row.leads} event requirements · ${row.vendors} active vendors`}
      onPress={() => navigation.navigate('GrowthMarketLocation', { location: row.key, period })} />)}
    {!visible.length && <Empty title="No matching locations" description="Search another location or change the reporting period." />}
  </Page>;
}

function MarketLocation({ period, location }: { period: string; location: string }) {
  const resource = useMarket(period);
  const row = resource.data.locations?.find((item: Data) => item.key === location);
  const services: Data[] = [...(row?.services || [])].sort((a, b) => b.count - a.count);
  return <Page {...resource} title="Location & Growth Details" subtitle={locationName(location)}>
    {row ? <>
      <GrowthMetrics items={[
        { label: `Event requirements · ${period}`, value: row.leads, icon: 'calendar-outline' },
        { label: 'Commercially active vendors now', value: row.vendors, icon: 'storefront-outline', color: '#187447' },
      ]} />
      {services.length > 0 && <GrowthFunnel title="Event requirements by service"
        items={services.map(service => ({ label: human(service.category) || 'Unspecified service', value: service.count }))} />}
      <Card><Txt bold>Coverage</Txt>
        <Txt muted size={13}>Demand uses the event city and requirement creation date. Vendor counts use the current business location.</Txt>
        <Txt muted size={13}>Review live service availability in the Vendor Demand-Supply Matching workspace.</Txt>
      </Card>
    </> : <Empty title="Location currently unavailable" description="Refresh the market list for the latest records." />}
  </Page>;
}
