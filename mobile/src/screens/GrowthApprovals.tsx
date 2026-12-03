import React, { useMemo, useState } from 'react';
import { internal } from '../api/runtime';
import type { Data } from '../api/client';
import { useSession } from '../auth/Session';
import { dashboardSources } from '../dashboardData';
import { GrowthBanner, GrowthMetrics, GrowthRow, GrowthTabs } from '../GrowthDesign';
import { Empty, ErrorNotice, Page, Txt, human, id, money, useResource } from '../ui';

export function GrowthApprovals({ navigation }: any) {
  const { activeDomain, can } = useSession();
  const finance = can('settlements.read') || can('settlements.approve');
  const vendors = can('vendors.read') && can('vendors.approve');
  if (activeDomain !== 'admin' || (!finance && !vendors)) return <Page title="Access unavailable" />;
  return <Approvals navigation={navigation} finance={finance} vendors={vendors} />;
}

function Approvals({ navigation, finance, vendors }: { navigation: any; finance: boolean; vendors: boolean }) {
  const [filter, setFilter] = useState('All');
  const source = useMemo(() => ({
    ...internal,
    call: async () => dashboardSources(internal, {
      ...(finance ? { finance: '/operations/approvals?status=PENDING&limit=10' } : {}),
      ...(vendors ? { vendors: '/external-users/organizations?tab=Manual%20Review&limit=10' } : {}),
    }),
  }), [finance, vendors]);
  const resource = useResource(source, 'growth-approvals');
  const financeRows: Data[] = resource.data.finance?.approvals || [];
  const vendorRows: Data[] = resource.data.vendors?.organizations || [];
  const filters = ['All', ...(finance ? ['Finance'] : []), ...(vendors ? ['Vendor KYC'] : [])];
  const active = filters.includes(filter) ? filter : 'All';
  return <Page {...resource} title="Growth Approval Centre" subtitle="Review pending service finance and vendor verification.">
    <GrowthBanner title="Approval queues" subtitle="Open the source record to make a decision." icon="checkmark-done-outline" dark />
    {!!resource.data.failed?.length && <ErrorNotice message="One or more approval queues could not refresh." retry={resource.refresh} />}
    <GrowthMetrics items={[
      ...(finance ? [{ label: 'Finance requests · latest 10', value: resource.data.finance ? financeRows.length : '—', icon: 'wallet-outline' }] : []),
      ...(vendors ? [{ label: 'Vendors in manual review', value: resource.data.vendors?.total ?? '—', icon: 'storefront-outline' }] : []),
    ]} />
    <GrowthTabs options={filters} active={active} onChange={setFilter} />
    {finance && active !== 'Vendor KYC' && <>
      <Txt bold>Finance requests</Txt>
      {financeRows.map(row => <GrowthRow key={id(row)} title={human(row.type)} subtitle={row.amount == null ? row.reason : money(row.amount)}
        status={human(row.status)} icon="wallet-outline" onPress={() => navigation.navigate('AdminRecord', { module: 'approvals', record: row })} />)}
      {resource.data.finance && !financeRows.length && <Empty title="No pending finance approvals" description="New requests for service payments appear here." />}
      <GrowthRow title="Open finance approvals" icon="list-outline" onPress={() => navigation.navigate('AdminModule', { module: 'approvals', tab: 'PENDING' })} />
    </>}
    {vendors && active !== 'Finance' && <>
      <Txt bold>Vendor manual review</Txt>
      {vendorRows.map(row => <GrowthRow key={id(row)} title={row.businessName} subtitle={human(row.category)} status="Review"
        icon="storefront-outline" onPress={() => navigation.navigate('AdminKyc', { vendorId: id(row) })} />)}
      {resource.data.vendors && !vendorRows.length && <Empty title="No vendors in manual review" description="Check the vendor directory for other verification states." />}
      <GrowthRow title="Open vendor verification" icon="list-outline" onPress={() => navigation.navigate('AdminModule', { module: 'vendors', tab: 'Manual Review' })} />
    </>}
  </Page>;
}
