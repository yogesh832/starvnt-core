import { useState } from 'react';
import vendorGroups from '../../../../server/src/common/auraVendorKnowledge.json';
import { inputCls } from './eventForms.jsx';

const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const groups = Object.entries(vendorGroups).map(([label, specialties]) => ({
  label,
  searchLabel: normalize(label),
  specialties: specialties.map(name => ({ name, searchName: normalize(name) })),
}));

export default function VendorSpecialtyBrowser() {
  const [query, setQuery] = useState('');
  const words = normalize(query).split(' ').filter(Boolean);
  const matches = groups.map(group => ({
    ...group,
    specialties: words.every(word => group.searchLabel.includes(word)) ? group.specialties
      : group.specialties.filter(({ searchName }) => words.every(word => searchName.includes(word))),
  })).filter(group => group.specialties.length);

  return (
    <div className="space-y-3 rounded-xl border border-gray-200 p-3">
      <label className="block text-sm font-semibold">
        Search vendor specialties
        <input type="search" className={inputCls} value={query} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} onChange={event => { event.stopPropagation(); setQuery(event.target.value); }} placeholder="Try wheelchair, wedding florists or drone" />
      </label>
      <p className="text-sm text-muted">Browse service ideas for your plan. You can name a specialty in a service’s details.</p>
      {matches.map(group => (
        <details
          key={`${group.label}-${Boolean(words.length)}`}
          open={words.length > 0}
          className="rounded-lg border border-gray-200 px-3 py-2"
        >
          <summary className="cursor-pointer text-sm font-semibold">{group.label} ({group.specialties.length})</summary>
          <ul className="mt-2 grid list-disc gap-x-6 gap-y-1 pl-5 text-sm sm:grid-cols-2">
            {group.specialties.map(({ name }) => <li key={name}>{name}</li>)}
          </ul>
        </details>
      ))}
      {!matches.length && <p role="status" className="text-sm text-muted">No matching vendor specialties.</p>}
    </div>
  );
}
