import { useState } from 'react';
import { EVENT_TYPES, EVENT_TYPE_LABELS, searchEventTypes } from '../../../../shared/eventTypes.js';
import { inputCls } from './eventForms.jsx';

const popular = ['wedding', 'birthday', 'corporate', 'puja', 'anniversary', 'social'];

export default function EventTypePicker({ value, onChange }) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const groups = expanded ? searchEventTypes(query) : [];
  const labelFor = id => id === 'other' ? 'Something else' : EVENT_TYPE_LABELS[id];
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
      {!expanded && <div className="flex flex-wrap gap-2">{popular.map(renderChoice)}</div>}
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls="planner-event-types"
        onClick={() => { setExpanded(!expanded); setQuery(''); }}
        className="customer-secondary-action"
      >
        {expanded ? 'Show common event types' : `Show all ${EVENT_TYPES.length - 1} event types`}
      </button>
      <div id="planner-event-types" hidden={!expanded}>
        {expanded && <>
          <label className="block text-sm font-semibold">
            Search event types
            <input type="search" className={inputCls} value={query} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} onChange={event => { event.stopPropagation(); setQuery(event.target.value); }} placeholder="Try Sangeet, product launch or blood donation" />
          </label>
          <div className="mt-3 grid gap-4">
            {groups.map(group => (
              <section key={group.label}>
                <h3 className="mb-2 text-sm font-semibold">{group.label}</h3>
                <div className="flex flex-wrap gap-2">{group.options.map(({ id }) => renderChoice(id))}</div>
              </section>
            ))}
            {!groups.length && <p role="status" className="text-sm text-muted">No matching event types. Choose Something else to enter your own.</p>}
          </div>
        </>}
      </div>
      {renderChoice('other')}
    </div>
  );
}
