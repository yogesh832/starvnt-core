import React from 'react';
import { internal } from '../api/runtime';
import { GrowthBanner, GrowthMetrics } from '../GrowthDesign';
import { Card, Empty, ErrorNotice, Page, Txt, human, useResource } from '../ui';

function result(key: string, value: any) {
  if (value == null) return 'No observations yet';
  if (typeof value === 'object' && 'percent' in value) return value.percent == null ? 'No observations yet' : `${value.percent}% (${value.numerator}/${value.denominator})`;
  if (typeof value === 'object' && 'meanScore' in value) return value.meanScore == null ? 'No responses yet' : `${Number(value.meanScore).toFixed(2)} / 5 (${value.responses} responses)`;
  if (key.endsWith('Ms')) return `${Math.round(Number(value) / 60000)} minutes`;
  return String(value);
}

export function ProductMetrics() {
  const r = useResource(internal, '/reports/product-metrics');
  const metrics = r.data.metrics || {};
  const entries = Object.entries(metrics).filter(([key]) => !['definitions', 'generatedAt', 'observedSince'].includes(key));
  return <Page {...r} title="Growth Analytics" subtitle="Business outcomes and reported usefulness.">
    <GrowthBanner title="Growth at a glance" subtitle="Review product outcomes and sample coverage." icon="bar-chart-outline" dark />
    <ErrorNotice message={r.error} />
    <GrowthMetrics items={entries.map(([key, value]) => ({ label: human(key.replace(/([a-z])([A-Z])/g, '$1 $2')), value: result(key, value), icon: 'pulse-outline' }))} />
    {!r.loading && !entries.length && <Empty title="No product observations available yet" />}
    {!!metrics.generatedAt && <Txt muted>Generated {new Date(metrics.generatedAt).toLocaleString()}. Observation-based metrics since {metrics.observedSince ? new Date(metrics.observedSince).toLocaleString() : 'no observations'}.</Txt>}
    {!!Object.keys(metrics.definitions || {}).length && <Card><Txt bold>Calculation definitions and coverage</Txt>{Object.entries(metrics.definitions).map(([key, value]) => <Txt key={key} muted>{human(key)}: {String(value)}</Txt>)}</Card>}
  </Page>;
}
