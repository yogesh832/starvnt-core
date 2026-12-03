import React, { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { internal } from '../api/runtime';
import type { Data } from '../api/client';
import { useSession } from '../auth/Session';
import { GrowthBanner, GrowthMetrics, GrowthRow, GrowthTabs } from '../GrowthDesign';
import { Button, Card, Choice, Empty, ErrorNotice, Field, Icon, Page, Pill, Txt, date, human, id, useAction, usePalette, useResource } from '../ui';

const path = '/growth/content';
const timezone = 'Asia/Kolkata';
const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthLabel = (month: string) => new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  .format(new Date(`${month}-01T00:00:00Z`));

function today() {
  const parts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date());
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}

export function GrowthContent({ navigation, route }: any) {
  const { activeDomain, can } = useSession();
  if (activeDomain !== 'admin' || !can('growth.read')) return <Page title="Access unavailable" />;
  const editable = can('growth.manage');
  if (route.name === 'GrowthContentCalendar') return <ContentCalendar editable={editable} navigation={navigation} />;
  const { contentId, plannedDate, channels } = route.params || {};
  if (contentId) return <ContentDetails navigation={navigation} contentId={contentId} editable={editable} />;
  if (!editable) return <Page title="Access unavailable" />;
  return <Page title="Create content plan">
    <ContentForm navigation={navigation} channels={channels || []} plannedDate={plannedDate || today()} />
  </Page>;
}

function ContentCalendar({ navigation, editable }: { navigation: any; editable: boolean }) {
  const c = usePalette();
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState('Month');
  const month = selected.slice(0, 7);
  const resource = useResource(internal, `${path}?month=${month}`);
  const items: Data[] = resource.data.items || [];
  const [year, monthNumber] = month.split('-').map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const selectedDay = Number(selected.slice(-2));
  const weekStart = selectedDay - new Date(Date.UTC(year, monthNumber - 1, selectedDay)).getUTCDay();
  const datesWithItems = new Set(items.map(item => item.plannedDate));
  const cells = Array.from({ length: Math.ceil((start + days) / 7) * 7 }, (_, index) => index - start + 1);
  const week = [Math.max(weekStart, 1), Math.min(weekStart + 6, days)];
  const visible = view === 'List' ? items : items.filter(item => {
    if (view === 'Month') return item.plannedDate === selected;
    const day = Number(item.plannedDate.slice(-2));
    return day >= week[0] && day <= week[1];
  });
  function moveMonth(offset: number) {
    setSelected(new Date(Date.UTC(year, monthNumber - 1 + offset, 1)).toISOString().slice(0, 10));
  }
  function openContent(row: Data) {
    navigation.navigate('GrowthContentPost', { contentId: id(row) });
  }
  return <Page {...resource} title="Marketing Content Calendar" subtitle="Plan marketing content and review upcoming drafts.">
    <GrowthBanner title="Content planning" subtitle="Organise your calendar and channel drafts." icon="calendar-outline" dark />
    {resource.data.items && <GrowthMetrics items={[
      { label: 'Drafts shown', value: items.filter(item => item.status === 'DRAFT').length, icon: 'create-outline' },
      { label: 'Planned items shown', value: items.filter(item => item.status === 'PLANNED').length, icon: 'calendar-outline' },
    ]} />}
    {resource.data.truncated && <Txt muted size={12}>Showing the first 500 items in this month.</Txt>}
    <GrowthTabs options={['Month', 'Week', 'List']} active={view} onChange={setView} />
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <CalendarArrow label="Previous month" icon="chevron-back" disabled={month === '2000-01'} onPress={() => moveMonth(-1)} />
        <Txt bold>{monthLabel(month)}</Txt>
        <CalendarArrow label="Next month" icon="chevron-forward" disabled={month === '2099-12'} onPress={() => moveMonth(1)} />
      </View>
      {view !== 'List' && <>
        <View style={{ flexDirection: 'row' }}>{dayNames.map(day => <Txt key={day} muted size={11}
          style={{ width: '14.28%', textAlign: 'center' }}>{day}</Txt>)}</View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((day, index) => {
            const current = day >= 1 && day <= days;
            const key = `${month}-${String(day).padStart(2, '0')}`;
            const active = view === 'Week' ? current && day >= week[0] && day <= week[1] : selected === key;
            return current ? <Pressable key={index} accessibilityRole="button" accessibilityLabel={`${date(key)}${datesWithItems.has(key) ? ', content planned' : ''}`}
              accessibilityState={{ selected: active }} onPress={() => setSelected(key)}
              style={{ width: '14.28%', minHeight: 44, borderRadius: 8, backgroundColor: active ? c.soft : c.card, alignItems: 'center', justifyContent: 'center' }}>
              <Txt size={13} bold={active}>{day}</Txt>
              <View style={{ height: 4, width: 4, borderRadius: 2, backgroundColor: datesWithItems.has(key) ? c.accent : 'transparent' }} />
            </Pressable> : <View key={index} style={{ width: '14.28%' }} />;
          })}
        </View>
      </>}
    </Card>
    {editable && <Button title="Create content plan" onPress={() =>
      navigation.navigate('GrowthContentPost', { plannedDate: selected, channels: resource.data.channels })} />}
    <Txt bold>{view === 'List' ? 'This month' : view === 'Week' ? `Week of ${monthLabel(month)} · ${week.join('–')}` : date(selected)} · IST</Txt>
    {visible.map(row => <GrowthRow key={id(row)} title={row.title} icon="calendar-outline" status={human(row.status)}
      subtitle={[date(row.plannedDate), row.plannedTime, row.channel].filter(Boolean).join(' · ')} onPress={() => openContent(row)} />)}
    {!visible.length && <Empty title="No content plans in this view" description="Plans appear here after they are saved." />}
  </Page>;
}

function CalendarArrow({ label, icon, disabled, onPress }: { label: string; icon: string; disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}>
    <Icon name={icon} size={18} />
  </Pressable>;
}

function ContentDetails({ contentId, navigation, editable }: { contentId: string; navigation: any; editable: boolean }) {
  const resource = useResource(internal, `${path}/${encodeURIComponent(contentId)}`);
  const [tab, setTab] = useState('Overview');
  const item = resource.data.item;
  return <Page {...resource} title="Content Details" subtitle={item?.title}>
    {item && <>
      <GrowthTabs options={editable ? ['Overview', 'Edit', 'History'] : ['Overview', 'History']} active={tab} onChange={setTab} />
      {tab === 'Overview' && <Card>
        <Pill>{human(item.status)}</Pill>
        <Txt bold>{item.title}</Txt>
        <Txt>{item.channel} · {date(item.plannedDate)} {item.plannedTime && ` · ${item.plannedTime} IST`}</Txt>
        {!!item.campaign && <Txt muted>Campaign · {item.campaign}</Txt>}
        {!!item.caption && <Txt>{item.caption}</Txt>}
      </Card>}
      {tab === 'Edit' && editable && <ContentForm key={item.revision} item={item} navigation={navigation} channels={resource.data.channels}
        onSaved={async () => { await resource.refresh(); setTab('Overview'); }} />}
      {tab === 'History' && (item.history || []).map((entry: Data, index: number) => <Card key={index}>
        <Txt bold>{human(entry.status)}</Txt><Txt muted>{new Date(entry.at).toLocaleString()}</Txt>
      </Card>)}
    </>}
  </Page>;
}

function ContentForm({ channels, item, navigation, plannedDate, onSaved }: {
  channels: string[]; item?: Data; navigation: any; plannedDate?: string; onSaved?: () => Promise<void>;
}) {
  const [form, setForm] = useState(() => ({
    title: String(item?.title || ''), campaign: String(item?.campaign || ''), caption: String(item?.caption || ''),
    channel: String(item?.channel || channels[0] || ''), plannedDate: String(item?.plannedDate || plannedDate || ''),
    plannedTime: String(item?.plannedTime || ''),
  }));
  const action = useAction();
  const intent = useRef({ fingerprint: '', key: '' });
  const fields = [
    ['title', 'Content title', 140], ['campaign', 'Campaign label', 140],
    ['caption', 'Caption', 2200], ['plannedDate', 'Date (YYYY-MM-DD)', 10], ['plannedTime', 'Time (HH:mm IST)', 5],
  ] as const;
  function save(status: 'DRAFT' | 'PLANNED') {
    void action.run(async () => {
      const body = { ...form, status, ...(item ? { revision: item.revision } : {}) };
      const fingerprint = JSON.stringify(body);
      if (intent.current.fingerprint !== fingerprint) intent.current = { fingerprint, key: Crypto.randomUUID() };
      await internal.call(item ? `${path}/${id(item)}` : path, item ? 'PUT' : 'POST', { ...body, idempotencyKey: intent.current.key });
      if (onSaved) await onSaved();
      else navigation.goBack();
    });
  }
  const invalid = !form.title.trim() || !form.channel || !/^20\d{2}-\d{2}-\d{2}$/.test(form.plannedDate);
  return <Card>
    {fields.map(([key, label, limit]) => <Field key={key} label={label} maxLength={limit} value={form[key]}
      editable={!action.busy} multiline={key === 'caption'} onChangeText={value => setForm(previous => ({ ...previous, [key]: value }))} />)}
    <Choice label="Planned channel" values={channels} value={form.channel} onChange={channel => setForm(previous => ({ ...previous, channel }))} />
    <Txt muted size={12}>Calendar plans record your intended post. Publish from the selected channel when the content is ready.</Txt>
    <ErrorNotice message={action.error} />
    <Button title="Save draft" secondary busy={action.busy} disabled={invalid} onPress={() => save('DRAFT')} />
    <Button title="Save to calendar" busy={action.busy} disabled={invalid || !form.caption.trim() || !form.plannedTime.trim()} onPress={() => save('PLANNED')} />
  </Card>;
}
