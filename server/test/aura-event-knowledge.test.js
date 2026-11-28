import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSystemPrompt } from '../src/customer/aura/systemPrompt.js';
import { buildVendorSystemPrompt } from '../src/external/aura/vendorSystemPrompt.js';
import { parseStatedEventType } from '../src/customer/aura/factBackfill.js';
import { resolveEventSwitch } from '../src/customer/aura/eventSwitch.js';
import { CATEGORIES, EVENT_TYPES, templateFor } from '../src/customer/services/planCatalog.js';
import { planOptions, validateFacts } from '../src/customer/services/events.service.js';
import { relevantVendorSpecialties } from '../src/common/auraEventKnowledge.js';
import vendorKnowledge from '../src/common/auraVendorKnowledge.json' with { type: 'json' };
import { EVENT_TYPE_GROUPS, searchEventTypes } from '../../shared/eventTypes.js';

test('all 41 vendor groups and every Phase 1 specialty are available to Aura lookup', () => {
  const specialties = Object.values(vendorKnowledge).flat();
  assert.equal(Object.keys(vendorKnowledge).length, 41);
  assert.equal(specialties.length, 1016);
  for (const specialty of new Set(specialties)) {
    assert.ok(Object.values(relevantVendorSpecialties(specialty)).flat().includes(specialty), specialty);
  }
  assert.deepEqual(
    relevantVendorSpecialties('List Accessibility & Special Guest Services')['Accessibility & Special Guest Services'],
    vendorKnowledge['Accessibility & Special Guest Services'],
  );
  assert.ok(!specialties.includes('Ticketing Platforms'));
  assert.ok(!specialties.includes('Ticket Checking Staff'));
});

test('Aura recognises specific occasions and can switch to an owned event by type', () => {
  const cases = [
    ['Plan a hybrid conference', 'hybrid_event'],
    ['Plan a blood donation camp', 'blood_drive'],
    ['We are arranging a memorial service', 'memorial'],
    ['Annaprashan', 'rice_ceremony'],
    ['Plan a Durga Puja', 'religious_festival'],
    ['Plan a wedding reception', 'wedding_reception'],
    ['আমার বিয়ে', 'wedding'],
  ];
  for (const [text, expected] of cases) assert.equal(parseStatedEventType(text, 'event.type'), expected, text);
  assert.equal(parseStatedEventType('Do you know a funeral florist?', null), null);

  const event = { id: 'a', title: 'Remembering Mira', eventType: 'memorial' };
  assert.deepEqual(resolveEventSwitch('switch to the memorial', [event]), { kind: 'switch', event });
  assert.deepEqual(resolveEventSwitch('switch to the prayer meeting', [event]), { kind: 'switch', event });
  assert.equal(resolveEventSwitch('change the memorial date', [event]), null);
});

test('event options, validation and service templates share the same event types', () => {
  assert.deepEqual(planOptions().eventTypes.map(type => type.value), EVENT_TYPES);
  for (const eventType of EVENT_TYPES) {
    assert.equal(validateFacts({ eventType }).eventType, eventType);
    assert.ok(Object.values(templateFor(eventType)).flat().every(category => CATEGORIES.includes(category)), eventType);
  }
  assert.ok(planOptions('last rites').template.recommended.includes('floristry'));
  assert.ok(planOptions('hybrid conference').template.essential.includes('live_streaming'));
  assert.deepEqual(templateFor('wedding_reception'), templateFor('wedding'));
  assert.deepEqual(planOptions('wedding_reception').budgetRanges, planOptions('wedding').budgetRanges);
});

test('the planner groups cover every named event and search recognises aliases', () => {
  const groupedIds = EVENT_TYPE_GROUPS.flatMap(group => group.options.map(option => option.id));
  assert.deepEqual(groupedIds.sort(), EVENT_TYPES.filter(id => id !== 'other').sort());
  const results = query => searchEventTypes(query).flatMap(group => group.options.map(option => option.id));
  assert.ok(results('Sangeet').includes('pre_wedding'));
  assert.ok(results('blood donation').includes('blood_drive'));
  assert.ok(results('product launch').includes('product_launch'));
  assert.deepEqual(results('unlisted occasion with no matches'), []);
});

test('both Aura prompts include relevant vendor specialties and event types', () => {
  const message = 'Do you have wheelchair rental providers for my memorial?';
  for (const build of [buildSystemPrompt, buildVendorSystemPrompt]) {
    const prompt = build({}, message);
    assert.match(prompt, /memorial \(Memorial \/ remembrance\)/);
    assert.match(prompt, /Relevant vendor specialties:.*Wheelchair Rental Providers/);
    assert.match(prompt, /Never present a specialty as an available vendor/);
  }
});
