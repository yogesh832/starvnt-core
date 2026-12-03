import React from 'react';
import { Pressable, View } from 'react-native';
import { KeyboardScrollView } from '../KeyboardScrollView';
import { growthPermissions } from './AdminGrowth';
import { visibleModules } from '../adminModules';
import { useSession } from '../auth/Session';
import { GrowthGradient } from '../GrowthDesign';
import { growthNavy } from '../Theme';
import { Icon, Txt } from '../ui';
import { prospectDesign } from './GrowthProspects';

const sections = [
  { title: 'Acquisition', items: [
    ['Customer Acquisition', 'people-outline', 'revenueCrm', 'Acquisition'],
    ['Vendor Onboarding & Verification', 'storefront-outline', 'vendors'],
    ['Customer directory', 'person-outline', 'customers'],
  ] },
  { title: 'Marketing & Sales', items: [
    ['Lead Pipeline', 'git-network-outline', 'revenueCrm', 'Pipeline'],
    ['Follow-ups', 'calendar-outline', 'revenueCrm', 'Tasks'],
    ['Quotation & Conversion Tracking', 'document-text-outline', 'revenueCrm', 'Quotes'],
    ['Vendor Demand-Supply Matching', 'layers-outline', 'revenueCrm', 'Matching'],
    ['Coupons', 'pricetag-outline', 'coupons'],
  ] },
  { title: 'Operations & Intelligence', items: [
    ['Growth Analytics', 'bar-chart-outline', 'productMetrics'],
    ['Founder reports', 'stats-chart-outline', 'reports'],
    ['Automation Centre', 'flash-outline', 'automation'],
    ['Events', 'calendar-outline', 'events'],
    ['Bookings & execution', 'clipboard-outline', 'bookings'],
    ['Availability', 'time-outline', 'availability'],
  ] },
  { title: 'Finance', items: [
    ['Financial Ledger & Payout', 'wallet-outline', 'financeGovernance'],
    ['Payments', 'card-outline', 'payments'],
    ['Finance approvals', 'checkmark-done-outline', 'approvals'],
  ] },
  { title: 'Settings', items: [
    ['Team & Permissions', 'people-circle-outline', 'users'],
    ['Settings', 'settings-outline', 'settings'],
    ['Audit logs', 'document-text-outline', 'audit'],
  ] },
];

export function GrowthMenu({ navigation, route }: any) {
  const { admin, can, activeDomain } = useSession();
  if (activeDomain !== 'admin') return null;
  const keys = new Set(visibleModules(admin).map(module => module.key));
  const quick = route.params?.quick === true;
  const groups = quick ? [
    { title: 'Quick actions', items: [
      ['Open lead pipeline', 'git-network-outline', 'revenueCrm', 'Pipeline'],
      ['Review vendor onboarding', 'storefront-outline', 'vendors'],
      ['Review finance approvals', 'checkmark-done-outline', 'approvals'],
      ['Review operational events', 'calendar-outline', 'events'],
    ] },
  ] : sections;
  return <View style={{ flex: 1, backgroundColor: growthNavy }}>
    <GrowthGradient dark />
    <KeyboardScrollView contentContainerStyle={{ gap: 15, padding: 14, paddingBottom: 30, maxWidth: 820, width: '100%', alignSelf: 'center' }}>
      {quick ? <Txt size={23} bold color="#fff">Quick actions</Txt> :
        <MenuLink current title="Growth Dashboard" icon="home" onPress={() => navigation.navigate('Main', { screen: 'Overview' }, { pop: true })} />}
      {groups.map(group => {
        const items = group.items.filter(([, , key]) => keys.has(key));
        return items.length > 0 && <View key={group.title} style={{ borderTopWidth: 1, borderColor: '#444054', paddingTop: 8 }}>
          {!quick && <Txt bold size={14} color="#fff">{group.title}</Txt>}
          {items.map(([title, icon, module, tab]) => <MenuLink key={title} title={title} icon={icon}
            onPress={() => navigation.navigate('AdminModule', { module, tab })} />)}
        </View>;
      })}
      {!quick && can('growth.read') && <View style={{ borderTopWidth: 1, borderColor: '#444054', paddingTop: 8 }}>
        <Txt bold size={14} color="#fff">Prospects & partnerships</Txt>
        {Object.entries(prospectDesign).map(([type, { title, icon }]) => <MenuLink key={type} title={title} icon={icon}
          onPress={() => navigation.navigate('GrowthProspects', { type })} />)}
      </View>}
      {!quick && <View>
        {can('vendors.read') && can('leads.read') && <MenuLink title="Market & Location Intelligence" icon="location-outline" onPress={() => navigation.navigate('GrowthMarket')} />}
        {can('growth.read') && <MenuLink title="Marketing Content Calendar" icon="calendar-outline" onPress={() => navigation.navigate('GrowthContentCalendar')} />}
        {can('operations.read') && <MenuLink title="Risk Management" icon="shield-checkmark-outline" onPress={() => navigation.navigate('GrowthRisk')} />}
        {(can('settlements.read') || can('settlements.approve') || (can('vendors.read') && can('vendors.approve'))) &&
          <MenuLink title="Growth Approval Centre" icon="checkmark-done-outline" onPress={() => navigation.navigate('GrowthApprovals')} />}
        <MenuLink title="Notification Centre" icon="notifications-outline" onPress={() => navigation.navigate('Main', { screen: 'CoreUpdates' }, { pop: true })} />
        {growthPermissions.academy.some(can) && <MenuLink title="Partner Academy" icon="school-outline" onPress={() => navigation.navigate('AdminAcademy')} />}
        {growthPermissions.meetings.some(can) && <MenuLink title="Growth Meetings" icon="calendar-outline" onPress={() => navigation.navigate('AdminMeetings')} />}
        <MenuLink title="Account" icon="person-circle-outline" onPress={() => navigation.navigate('Main', { screen: 'Me' }, { pop: true })} />
      </View>}
      {quick && !groups[0].items.some(([, , key]) => keys.has(key)) && <Txt color="#ddd8ea">No quick actions are assigned to your account.</Txt>}
    </KeyboardScrollView>
  </View>;
}

function MenuLink({ title, icon, onPress, current = false }: {
  title: string; icon: string; onPress: () => void; current?: boolean;
}) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12, paddingHorizontal: 10, borderRadius: 10, overflow: 'hidden' }}>
    {current && <GrowthGradient />}
    <Icon name={icon} size={20} color="#eee6ff" />
    <Txt color="#fff" size={14} bold={current}>{title}</Txt>
  </Pressable>;
}
