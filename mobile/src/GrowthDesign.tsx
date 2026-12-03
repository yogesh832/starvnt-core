import React, { useId } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Card, Icon, Txt, usePalette } from './ui';
import { growthNavy } from './Theme';

export function GrowthGradient({ dark = false }: { dark?: boolean }) {
  const gradient = `growth${useId().replace(/[^a-z\d_-]/gi, '')}`;
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%">
      <Defs><LinearGradient id={gradient} x1="0%" y1="100%" x2="100%" y2="0%">
        <Stop offset="0%" stopColor={dark ? '#15142d' : '#4320ad'} />
        <Stop offset="65%" stopColor={dark ? growthNavy : '#6924d8'} />
        <Stop offset="100%" stopColor={dark ? '#261446' : '#953af3'} />
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill={`url(#${gradient})`} />
    </Svg>
  </View>;
}

export function GrowthHeader({ name, navigation, back = false }: {
  name?: string;
  navigation: any;
  back?: boolean;
}) {
  const initials = name?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: growthNavy }}>
    <GrowthGradient dark />
    <View style={styles.header}>
      <HeaderButton icon={back ? 'arrow-back' : 'menu'} label={back ? 'Go back' : 'Open Growth OS menu'}
        onPress={() => back ? navigation.goBack() : navigation.navigate('GrowthMenu', { quick: false }, { pop: true })} />
      <View style={styles.brand} accessibilityLabel="STARVNT Growth OS">
        <Icon name="star" color="#a962f7" size={30} />
        <View><Txt bold color="#fff" size={16}>STARVNT</Txt><Txt color="#ddd8ea" size={11}>Growth OS</Txt></View>
      </View>
      <HeaderButton icon="notifications-outline" label="Notification centre"
        onPress={() => navigation.navigate('Main', { screen: 'CoreUpdates' }, { pop: true })} />
      <Pressable accessibilityRole="button" accessibilityLabel="Account" style={styles.headerButton}
        onPress={() => navigation.navigate('Main', { screen: 'Me' }, { pop: true })}>
        <View style={styles.avatar}>{initials ? <Txt size={11} bold color="#fff">{initials}</Txt> : <Icon name="person-outline" size={16} color="#fff" />}</View>
      </Pressable>
    </View>
  </SafeAreaView>;
}

function HeaderButton({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.headerButton}>
    <Icon name={icon} color="#fff" size={22} />
  </Pressable>;
}

export function GrowthBanner({ title, subtitle, icon, dark = false }: {
  title: string; subtitle: string; icon: string; dark?: boolean;
}) {
  return <View style={styles.banner}>
    <GrowthGradient dark={dark} />
    <View style={{ flex: 1 }}>
      <Txt size={23} bold color="#fff">{title}</Txt>
      <Txt size={13} color="#f2eaff">{subtitle}</Txt>
    </View>
    <Icon name={icon} size={47} color="#dfc2ff" />
  </View>;
}

export function GrowthMetrics({ items }: { items: { label: string; value: string | number; icon: string; color?: string }[] }) {
  const c = usePalette();
  return <View style={styles.metrics}>
    {items.map(({ label, value, icon, color }) =>
      <View key={label} style={[styles.metric, { backgroundColor: c.card, borderColor: c.line }]}>
        <Icon name={icon} color={color} size={20} />
        <Txt bold size={18}>{value}</Txt>
        <Txt size={12} muted>{label}</Txt>
      </View>)}
  </View>;
}

export function GrowthTabs({ options, active, onChange }: {
  options: readonly string[]; active: string; onChange: (value: string) => void;
}) {
  const c = usePalette();
  return <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: c.soft }]}>
    {options.map(option => {
      const selected = option === active;
      return <Pressable key={option} onPress={() => onChange(option)} accessibilityRole="tab"
        accessibilityState={{ selected }} style={styles.tab}>
        {selected && <GrowthGradient />}
        <Txt size={12} bold color={selected ? '#fff' : c.ink} style={{ textAlign: 'center' }}>{option}</Txt>
      </Pressable>;
    })}
  </View>;
}

export function GrowthFunnel({ title, items }: {
  title: string; items: { label: string; value: number }[];
}) {
  const c = usePalette();
  const max = Math.max(...items.map(item => item.value), 1);
  return <Card>
    <Txt bold>{title}</Txt>
    {items.map(({ label, value }) =>
      <View key={label} style={styles.funnelRow} accessible accessibilityLabel={`${label}, ${value}`}>
        <Txt size={12} style={{ width: 94 }}>{label}</Txt>
        <View style={[styles.funnelTrack, { backgroundColor: c.soft }]}>
          <View style={{ width: `${100 * value / max}%`, height: '100%', overflow: 'hidden', borderRadius: 4 }}><GrowthGradient /></View>
        </View>
        <Txt size={13} bold style={{ minWidth: 34, textAlign: 'right' }}>{value}</Txt>
      </View>)}
  </Card>;
}

export function GrowthRow({ title, subtitle, icon, status, onPress }: {
  title: string; subtitle?: string; icon: string; status?: string; onPress: () => void;
}) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.soft : c.card, borderColor: c.line }]}>
    <View style={[styles.rowIcon, { backgroundColor: c.soft }]}><Icon name={icon} size={20} /></View>
    <View style={{ flex: 1, gap: 2 }}>
      <Txt bold size={14}>{title}</Txt>
      {!!subtitle && <Txt size={12} muted>{subtitle}</Txt>}
    </View>
    {!!status && <Txt color={c.accent} size={11} bold style={[styles.status, { backgroundColor: c.soft }]}>{status}</Txt>}
    <Icon name="chevron-forward" size={15} color={c.muted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, minHeight: 61 },
  brand: { flex: 1, alignItems: 'center', flexDirection: 'row', gap: 7 },
  headerButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 31, height: 31, borderRadius: 16, backgroundColor: '#4e3378', alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 15, overflow: 'hidden' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flexGrow: 1, flexBasis: '46%', borderWidth: 1, borderRadius: 13, padding: 11, gap: 2 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 14, padding: 3, gap: 2 },
  tab: { flexGrow: 1, flexBasis: '22%', paddingHorizontal: 6, minHeight: 44, justifyContent: 'center', borderRadius: 11, overflow: 'hidden' },
  funnelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  funnelTrack: { flex: 1, height: 10, borderRadius: 5, overflow: 'hidden' },
  row: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 9, borderWidth: 1, borderRadius: 13 },
  rowIcon: { width: 35, height: 35, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  status: { paddingVertical: 4, paddingHorizontal: 7, maxWidth: '27%', borderRadius: 9, textAlign: 'center' },
});
