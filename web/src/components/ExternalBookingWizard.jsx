import ExternalBookingWizardView from './ExternalBookingWizardView.jsx';
import { useEffect, useRef, useState } from 'react';
import { externalApi } from '../lib/api.js';
import { externalBookingRequest, externalWizardSteps, validateExternalWizardStep } from '../../../shared/externalBookingWizard.js';
import { externalBookingUploadError } from '../../../shared/externalBookingUploads.js';

export default function ExternalBookingWizard({ initial, services = [], resources = [], onSaved, onCancel }) {
  const [form, setForm] = useState(() => ({ date: '', endDate: '', allDay: false, startTime: '09:00', endTime: '18:00', timezone: 'Asia/Kolkata', recordType: 'EXTERNAL_COMMITMENT', scope: 'BUSINESS', reason: 'External Customer Booking', ...initial, external: { ...initial?.external }, vendorService: initial?.vendorService?._id || initial?.vendorService || '', externalBooking: { acquisitionChannel: initial?._id ? 'LEGACY_UNKNOWN' : 'DIRECT', lifecycle: initial?._id ? 'CONFIRMED' : 'ENQUIRY', totalAmount: 0, lineItems: [], ...initial?.externalBooking, allocations: initial?.externalBooking?.allocations || [], buffers: { ...initial?.externalBooking?.buffers } } }));
  const [step, setStep] = useState(0), [error, setError] = useState(''), [busy, setBusy] = useState(false), [confirmed, setConfirmed] = useState(false);
  const [files, setFiles] = useState([]), [fileKind, setFileKind] = useState('CONTRACT'), [created, setCreated] = useState(null);
  const [pendingSave, setPendingSave] = useState(false);
  const pendingBody = useRef(null);
  const panel = useRef(null), intent = useRef(null);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    const target = step === 0 ? panel.current?.closest('.ebw') : panel.current;
    target?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [step]);
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const ext = (key, value) => setForm(current => ({ ...current, external: { ...current.external, [key]: value } }));
  const booking = (key, value) => setForm(current => ({ ...current, externalBooking: { ...current.externalBooking, [key]: value } }));
  const b = form.externalBooking;

  function next() {
    const native = panel.current?.querySelectorAll('input, select, textarea') || [];
    for (const input of native) if (!input.checkValidity()) {
      const details = input.closest('details');
      if (details) details.open = true;
      input.reportValidity();
      return;
    }
    const message = validateExternalWizardStep(form, step);
    if (message) return setError(message);
    setError(''); setStep(current => Math.min(5, current + 1));
  }
  function pickFiles(event) {
    const nextFiles = Array.from(event.target.files || []);
    event.target.value = '';
    const message = externalBookingUploadError(nextFiles, { queuedCount: files.length, existingCount: initial?.externalBooking?.attachments?.length || 0 });
    if (message) { setError(message); return; }
    setFiles(current => [...current, ...nextFiles.map(file => ({ file, kind: fileKind, key: crypto.randomUUID(), uploaded: false }))]); setError(''); event.target.value = '';
  }
  async function save(draft = false) {
    if (!confirmed) return setError('Confirm that the booking details are genuine and you are authorized to record them.');
    if (!pendingBody.current && !created) for (let i = 0; i < externalWizardSteps.length; i++) { const message = validateExternalWizardStep(draft ? { ...form, externalBooking: { ...b, lifecycle: 'ENQUIRY' } } : form, i); if (message) { setStep(i); setError(message); return; } }
    setBusy(true); setError('');
    try {
      let row = created;
      if (!row) {
        const body = externalBookingRequest(form, { draft });
        const fingerprint = JSON.stringify(body);
        if (intent.current?.fingerprint !== fingerprint) intent.current = { fingerprint, key: crypto.randomUUID() };
        pendingBody.current ||= { ...body, idempotencyKey: intent.current.key };
        setPendingSave(true);
        const response = await externalApi.call(`/vendor/external-bookings${initial?._id ? `/${initial._id}` : ''}`, { method: initial?._id ? 'PATCH' : 'POST', body: pendingBody.current });
        if (!response.ok || !response.booking?._id) throw new Error('The save could not be confirmed. Retry with the same request.');
        pendingBody.current = null; setPendingSave(false);
        row = response.booking; setCreated(row);
      }
      for (const item of files.filter(item => !item.uploaded)) {
        const body = new FormData(); body.append('file', item.file); body.append('kind', item.kind); body.append('idempotencyKey', item.key);
        await externalApi.call(`/vendor/external-bookings/${row._id}/attachments`, { method: 'POST', body });
        setFiles(current => current.map(file => file.key === item.key ? { ...file, uploaded: true } : file));
      }
      const latest = await externalApi.call(`/vendor/external-bookings/${row._id}`);
      onSaved(latest.booking || row);
    } catch (err) { if (err.status >= 400 && err.status < 500) { pendingBody.current = null; setPendingSave(false); } setError([err.data?.message || err.message, ...(err.data?.conflicts || []).map(conflict => conflict.detail || conflict.type)].filter(Boolean).join(' · ')); }
    finally { setBusy(false); }
  }
  return <ExternalBookingWizardView {...{ form, initial, services, resources, step, setStep, ext, booking, set, setForm, panel, busy, pendingSave, created, error, setError, confirmed, setConfirmed, files, setFiles, fileKind, setFileKind, pickFiles, next, save, onSaved, onCancel }} />;
}
