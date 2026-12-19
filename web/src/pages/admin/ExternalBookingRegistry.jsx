import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../../lib/api.js';
import { useAdminAuth } from '../../auth/AdminAuthContext.jsx';
import { EXTERNAL_SOURCES, EXTERNAL_STAGES, human } from '../../components/ExternalBookingFields.jsx';

const input = 'block w-full min-w-0 rounded-lg border p-2.5 bg-white text-slate-900 dark:bg-slate-900 dark:text-white';
const button = 'min-h-11 rounded-xl border px-4 text-sm disabled:opacity-50';
const money = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const base = '/availability/external-bookings';
const initialFilters = { partnerName: '', vendor: '', from: '', to: '', category: '', source: '', lifecycle: '', location: '', review: '', conflict: '' };
export default function ExternalBookingRegistry() {
  const { can } = useAdminAuth();
  const [filters, setFilters] = useState(initialFilters), [applied, setApplied] = useState(initialFilters), [page, setPage] = useState(0);
  const [data, setData] = useState(null), [detail, setDetail] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const [review, setReview] = useState('FLAGGED'), [reason, setReason] = useState('');
  const listGeneration = useRef(0), detailGeneration = useRef(0), intent = useRef(null);
  async function load() {
    const generation = ++listGeneration.current; setBusy(true);
    try {
      const query = new URLSearchParams({ ...Object.fromEntries(Object.entries(applied).filter(([, value]) => value)), page });
      const result = await adminApi.call(`${base}?${query}`);
      if (generation === listGeneration.current) { setData(result); setError(''); }
    } catch (e) { if (generation === listGeneration.current) setError(e.data?.message || e.message); }
    finally { if (generation === listGeneration.current) setBusy(false); }
  }
  useEffect(() => { load(); return () => { listGeneration.current++; }; }, [applied, page]);
  async function open(id) {
    const generation = ++detailGeneration.current; setBusy(true); setDetail(null); setMessage(''); setReason(''); intent.current = null;
    try { const result = await adminApi.call(`${base}/${id}`); if (generation === detailGeneration.current) { setDetail(result); setReview(result.booking.review === 'FLAGGED' ? 'RESOLVED' : 'FLAGGED'); setError(''); } }
    catch (e) { if (generation === detailGeneration.current) setError(e.data?.message || e.message); }
    finally { if (generation === detailGeneration.current) setBusy(false); }
  }
  async function saveReview(event) {
    event.preventDefault(); if (!detail || busy) return;
    const body = { review, reason, revision: detail.booking.revision };
    const fingerprint = JSON.stringify(body);
    if (intent.current?.fingerprint !== fingerprint) intent.current = { fingerprint, key: crypto.randomUUID() };
    setBusy(true); setError('');
    try { await adminApi.call(`${base}/${detail.booking._id}/review`, { method: 'POST', body: { ...body, idempotencyKey: intent.current.key } }); await open(detail.booking._id); await load(); setMessage('Review saved with actor, time, reason and prior state. Partner booking and financial declarations are preserved.'); }
    catch (e) { setError(e.data?.message || e.message); }
    finally { setBusy(false); }
  }
  const set = (key, value) => setFilters(current => ({ ...current, [key]: value }));
  const select = (key, label, options) => <label className="text-sm">{label}<select className={input} value={filters[key]} onChange={e => set(key, e.target.value)}><option value="">All</option>{options.map(value => <option key={value} value={value}>{human(value)}</option>)}</select></label>;
  const booking = detail?.booking;
  return <div className="space-y-5 p-3 sm:p-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-extrabold">External Booking Management</h1><p className="mt-2 text-sm text-muted">Partner-reported work acquired outside STARVNT. One saved record, reflected here directly; amounts remain outside Core payments and settlements.</p></div><button className={button} disabled={busy} onClick={load}>Refresh registry</button></header>
    <form className="grid gap-3 rounded-2xl border p-4 sm:grid-cols-2 xl:grid-cols-3" onSubmit={e => { e.preventDefault(); setApplied({ ...filters }); setPage(0); setDetail(null); detailGeneration.current++; }}>
      {[['partnerName', 'Partner name'], ['vendor', 'Partner ID'], ['category', 'Business category'], ['location', 'Event city']].map(([key, label]) => <label className="text-sm" key={key}>{label}<input className={input} maxLength={160} value={filters[key]} onChange={e => set(key, e.target.value)} /></label>)}
      {['from', 'to'].map(key => <label className="text-sm" key={key}>{key === 'from' ? 'Event from' : 'Event until'}<input className={input} type="date" value={filters[key]} onChange={e => set(key, e.target.value)} /></label>)}
      {select('source', 'Acquisition source', EXTERNAL_SOURCES)}{select('lifecycle', 'Partner booking stage', Object.keys(EXTERNAL_STAGES))}{select('review', 'Administrative review', ['UNREVIEWED', 'FLAGGED', 'RESOLVED'])}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.conflict === 'recorded'} onChange={e => set('conflict', e.target.checked ? 'recorded' : '')} />Recorded calendar conflict review only</label>
      <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-3"><button className={button} disabled={busy}>Apply filters</button><button className={button} disabled={busy} type="button" onClick={() => { setFilters(initialFilters); setApplied({ ...initialFilters }); setPage(0); setDetail(null); detailGeneration.current++; }}>Clear filters</button><Link className={`${button} inline-flex items-center`} to="/admin/availability">Availability & conflicts</Link></div>
    </form>
    {error && <p className="rounded-xl border border-red-500 p-3" role="alert">{error} Saved results may be stale. Refresh to retry.</p>}{message && <p className="rounded-xl border border-emerald-500 p-3" role="status">{message}</p>}{busy && <p role="status">Loading / saving external records…</p>}
    <div className="grid items-start gap-5 xl:grid-cols-2"><section className="space-y-3" aria-label="External booking registry"><h2 className="font-bold">Saved external records</h2>{!busy && data?.records.length === 0 && !error && <p>No records match these filters.</p>}{data?.records.map(row => <button className={`w-full min-w-0 rounded-xl border p-4 text-left ${booking?._id === row._id ? 'border-indigo-500 ring-1 ring-indigo-500' : ''}`} disabled={busy} key={row._id} onClick={() => open(row._id)}><strong className="block break-words">{row.vendorName} · {row.externalBooking.eventName || row.external?.eventType || 'Private external event'}</strong><span className="block text-sm">{row.date} – {row.endDate || row.date} · {human(row.externalBooking.lifecycle)} · {human(row.externalBooking.acquisitionChannel)}</span><span className="block text-sm">{row.serviceLocation?.city || 'City not provided'} · {human(row.review)}</span>{row.financials && <span className="block text-sm">Vendor-reported value {money(row.financials.totalAmount)} · Outstanding {money(row.financials.outstandingAmount)}</span>}<span className="mt-1 block break-all text-xs text-muted">Record {row._id}</span></button>)}{data && <div className="flex items-center gap-3"><button className={button} disabled={busy || page === 0} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page + 1}</span><button className={button} disabled={busy || !data.hasMore} onClick={() => setPage(page + 1)}>Next</button></div>}</section>
      {booking && <section className="min-w-0 space-y-4 rounded-2xl border p-4" aria-label="External booking detail"><h2 className="break-words text-xl font-bold">{booking.externalBooking.eventName || booking.external?.eventType || 'External booking'}</h2><p className="text-sm">{booking.vendorName} · {booking.category} · {human(booking.externalBooking.lifecycle)} · {human(booking.review)}</p><p className="break-all text-xs">Partner {booking.vendor} · Record {booking._id} · Revision {booking.revision}</p>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">{[['Source', human(booking.externalBooking.acquisitionChannel)], ['Schedule', `${booking.date} to ${booking.endDate || booking.date} · ${booking.allDay ? 'Full day' : `${booking.startTime}–${booking.endTime}`} · ${booking.timezone}`], ['Customer', booking.external?.customerName], ['Phone', booking.external?.customerPhone], ['Email', booking.external?.customerEmail], ['Venue / address', [booking.external?.venueName, booking.external?.location].filter(Boolean).join(' · ')], ['City', booking.serviceLocation?.city], ['Capacity reservation', booking.capacityReserved ? 'Reserves capacity under current schedule policy' : 'Does not reserve capacity'], ['Contract value', booking.financials && money(booking.financials.totalAmount)], ['Agreed advance', detail.financialDataVisible && money(booking.externalBooking.agreedAdvance)], ['Reported receipts', booking.financials && money(booking.financials.receivedAmount)], ['Reported refunds', booking.financials && money(booking.financials.refundedAmount)], ['Outstanding', booking.financials && money(booking.financials.outstandingAmount)]].filter(([, value]) => value !== undefined && value !== null && value !== false && value !== '').map(([label, value]) => <div className="min-w-0" key={label}><dt className="text-xs text-muted">{label}</dt><dd className="break-words">{value}</dd></div>)}</dl>
      {!detail.personalDataVisible && <p className="text-sm">Customer contacts, private venue details and event title require personal-data permission.</p>}{!detail.financialDataVisible && <p className="text-sm">Financial declarations require payment read permission.</p>}
      <div className="rounded-xl border p-3 text-sm"><h3 className="font-bold">Operational schedule check</h3><p>Checked {new Date(booking.conflictCheckedAt).toLocaleString('en-IN')}. Current estimate; saving changes still rechecks feasibility.</p>{booking.conflicts.length ? booking.conflicts.map((c, i) => <p key={i}>{human(c.type)} · {c.detail}</p>) : <p>No current conflict found for this record.</p>}<p>Services: {booking.services.map(service => service.name).join(', ') || 'Custom / not assigned'}</p><p>Resources: {booking.resources.map(resource => `${resource.name} (capacity ${resource.capacityUnits})`).join(', ') || 'None assigned'}</p></div>
      {detail.documentsVisible && <><section className="space-y-2"><h3 className="font-bold">Private supporting documents</h3>{!booking.externalBooking.attachments?.length && <p className="text-sm">No private documents attached.</p>}{booking.externalBooking.attachments?.map(attachment => <button className={`${button} mr-2 break-all`} disabled={busy} key={attachment._id} onClick={async () => { setBusy(true); try { const result = await adminApi.call(`${base}/${booking._id}/attachments/${attachment._id}/download`); window.open(result.url, '_blank', 'noopener,noreferrer'); } catch (e) { setError(e.data?.message || e.message); } finally { setBusy(false); } }}>{human(attachment.kind)} · {attachment.name}</button>)}</section><details><summary className="min-h-11 cursor-pointer font-bold">Declarations & audit history</summary><p className="whitespace-pre-wrap text-sm">{booking.external?.notes}</p><ol className="space-y-2">{booking.history?.map((entry, i) => <li key={i} className="min-w-0 border-b py-2 text-xs"><p className="break-words">{human(entry.action)} · {new Date(entry.at).toLocaleString('en-IN')} · {entry.role} · {entry.reason}</p><pre className="overflow-auto">{JSON.stringify({ before: entry.before, after: entry.after }, null, 2)}</pre></li>)}</ol></details></>}
      {can('vendors.update') && <form className="space-y-3 rounded-xl border p-3" onSubmit={saveReview}><h3 className="font-bold">Administrative review flag</h3><p className="text-sm">Flag or resolve operational questions without changing the original Partner declaration or verifying its payments.</p><label className="block text-sm">Review state<select className={input} value={review} onChange={e => setReview(e.target.value)}><option value="FLAGGED">Flag for review</option>{booking.review === 'FLAGGED' && <option value="RESOLVED">Resolve flag</option>}</select></label><label className="block text-sm">Review reason<textarea className={input} required minLength={5} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label><button className={button} disabled={busy}>Save review flag</button></form>}
      </section>}
    </div>
  </div>;
}
