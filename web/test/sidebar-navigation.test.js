import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCollapsed, saveCollapsed, sidebarPreferenceKey, swipeDirection } from '../src/components/navigation/sidebarState.ts';

test('sidebar preferences stay independent for Customer and Partner and survive reload', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  saveCollapsed('customer', true, storage);
  saveCollapsed('partner', false, storage);
  assert.equal(readCollapsed('customer', storage), true);
  assert.equal(readCollapsed('partner', storage, true), false);
  assert.notEqual(sidebarPreferenceKey('customer'), sidebarPreferenceKey('partner'));
});
test('blocked storage and invalid preferences fall back safely without breaking navigation', () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(readCollapsed('customer', blocked, true), true);
  assert.doesNotThrow(() => saveCollapsed('customer', false, blocked));
  assert.equal(readCollapsed('partner', { getItem: () => 'invalid' }, false), false);
  assert.equal(readCollapsed('customer', undefined, true), true);
});
test('drawer swipes recognize intent without treating vertical scrolling or small taps as swipes', () => {
  const origin = { x: 10, y: 100 };
  assert.equal(swipeDirection(origin, { x: 100, y: 115 }), 'right');
  assert.equal(swipeDirection({ x: 200, y: 100 }, { x: 100, y: 110 }), 'left');
  assert.equal(swipeDirection(origin, { x: 60, y: 100 }), null);
  assert.equal(swipeDirection(origin, { x: 80, y: 200 }), null);
  assert.equal(swipeDirection(origin, { x: 80, y: 160 }), null);
});

import { PARTNER_NAVIGATION_GROUPS } from '../src/pages/vendor/partnerNavigation.ts';
test('Partner groups retain every existing destination exactly once', () => {
  const keys = PARTNER_NAVIGATION_GROUPS.flatMap(group => [...group.keys]);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual([...keys].sort(), ['dashboard','enquiries','quotes','bookings','payments','portfolio','services','availability','reviews','analytics','seo','partner-program','updates','profile'].sort());
});
