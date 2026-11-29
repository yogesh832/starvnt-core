import { useState } from 'react';
import { EVENT_TYPES, EVENT_TYPE_LABELS, searchEventTypes } from '../../../../shared/eventTypes.js';
import { inputCls } from './eventForms.jsx';

const popular = ['wedding', 'birthday', 'corporate', 'puja', 'anniversary', 'social'];

export default function EventTypePicker({ value, onChange, initiallyExpanded = false, otherLabel = 'Something else' }) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const [query, setQuery] = useState('');
  const searching = Boolean(query.trim());
  const showGroups = expanded || searching;
  const groups = showGroups ? searchEventTypes(query) : [];
  const labelFor = id => id === 'other' ? otherLabel : EVENT_TYPE_LABELS[id];
  const renderChoice = id => (
    <button
      key={id}
      type="button"
      aria-pressed={value === id}
      onClick={() => onChange(id)}
      className={`rounded-xl border px-3 py-2 text-left text-sm font-semibold ${value === id ? 'border-primary bg-primary-soft text-primary' : 'border-gray-200 text-navy'}`}
    >
      {labelFor(id)}
    </button>
  );

  return (
    <div role="group" aria-label="Event type" className="mb-4 space-y-3">
      <p className="text-sm font-semibold">Event type{value ? ` · ${labelFor(value)}` : ''}</p>
      <label className="block text-sm font-semibold">
        Search event types
        <input type="search" className={inputCls} value={query} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} onChange={event => { event.stopPropagation(); setQuery(event.target.value); }} placeholder="Try Sangeet, product launch or blood donation" />
      </label>
      {!showGroups && <div className="flex flex-wrap gap-2">{popular.map(renderChoice)}</div>}
      {!searching && (
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className="customer-secondary-action"
      >
        {expanded ? 'Show common event types' : `Show all ${EVENT_TYPES.length - 1} event types`}
      </button>
      )}
      {showGroups && (
          <div className="mt-3 grid gap-4">
            {groups.map(group => (
              <section key={group.label}>
                <h3 className="mb-2 text-sm font-semibold">{group.label}</h3>
                <div className="flex flex-wrap gap-2">{group.options.map(({ id }) => renderChoice(id))}</div>
              </section>
            ))}
            {!groups.length && <p role="status" className="text-sm text-muted">No matching event types.</p>}
          </div>
      )}
      {renderChoice('other')}
    </div>
  );
}
