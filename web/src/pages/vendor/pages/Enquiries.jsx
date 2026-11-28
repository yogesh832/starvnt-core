import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Page, Card } from './shared.jsx';
import { StatusChip } from '../../../components/ui.jsx';
import Icon from '../../../components/Icon.jsx';
import { externalApi } from '../../../lib/api.js';
import VendorMessageField from '../VendorMessageField.jsx';

const DECLINE_REASON_LIMIT = 500;

export default function Enquiries() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requestedRecord = params.get('record');
  const [openingChat, setOpeningChat] = useState(false);
  async function openEnquiryChat(opportunity) {
    if (openingChat) return;
    setOpeningChat(true);
    try {
      const result = await externalApi.call(`/vendor/messages/context/opportunity/${opportunity.dbId}`, { method: 'POST' });
      if (!result.ok || !result.thread?._id) throw new Error('Could not open this enquiry’s conversation.');
      navigate(`/vendor/updates?tab=messages&thread=${result.thread._id}`);
    } catch (error) {
      setFeedback({ message: error.message, error: true });
    } finally {
      setOpeningChat(false);
    }
  }
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [accessLocked, setAccessLocked] = useState(false);
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState(null);
  const [quoteModalOpp, setQuoteModalOpp] = useState(null);
  const [quoteRequestKey, setQuoteRequestKey] = useState('');
  const [basePrice, setBasePrice] = useState(0);
  const [travelFee, setTravelFee] = useState(0);
  const [equipmentFee, setEquipmentFee] = useState(0);
  const [setupFee, setSetupFee] = useState(0);
  const [additionalFee, setAdditionalFee] = useState(0);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [declineDraft, setDeclineDraft] = useState(null);
  const [declining, setDeclining] = useState(false);
  const [decidingChangeId, setDecidingChangeId] = useState(null);

  useEffect(() => {
    if (!requestedRecord || loading || loadError) return;
    const record = opportunities.find(row => row.dbId === requestedRecord);
    if (record) setExpanded(record.id);
    else setFeedback({ message: 'This enquiry is unavailable or is not authorized for your account.', error: true });
  }, [requestedRecord, opportunities, loading, loadError]);

  useEffect(() => {
    let active = true;
    async function loadLiveOpportunities() {
      try {
        setLoading(true);
        setLoadError('');
        setAccessLocked(false);
        const res = await externalApi.call('/vendor/opportunities');
        if (!active) return;
        if (!res.ok || !Array.isArray(res.opportunities)) throw new Error('Enquiry records could not be confirmed.');
        if (res.ok && Array.isArray(res.opportunities)) {
          const mapped = res.opportunities.map((o) => ({
            id: o._id,
            dbId: o._id,
            customerId: o.customer?._id || o.customer,
            customerName: o.customer?.fullName || o.customerName || 'Customer enquiry',
            eventType: o.eventType || o.eventName || 'Event enquiry',
            serviceId: o.vendorService,
            service: o.serviceName,
            status: o.status === 'NEW' ? 'New' : o.status,
            hasQuote: typeof o.hasQuote === 'boolean' ? o.hasQuote : null,
            quoteStatus: o.quoteStatus || null,
            updatedAt: o.updatedAt || undefined,
            ago: 'Matched opportunity',
            date: o.eventDate,
            location: `${o.serviceLocation?.address || ''} ${o.serviceLocation?.locality || o.serviceLocation?.city || 'Venue'}`.trim(),
            guests: o.guestCount || 'As required',
            capability: o.requiredCapability || '',
            coverage: o.coverageStatus === 'EXTENDED_SERVICE_REQUIRED' ? 'Extended coverage needs confirmation' : 'Standard coverage match',
            availability: o.coverageStatus === 'EXTENDED_SERVICE_REQUIRED' ? 'Extended distance - confirmation required' : 'Not confirmed by vendor',
            travel: o.estimatedTravel || 'Local Transit',
            travelCost: o.travelCost ? `₹${Number(o.travelCost).toLocaleString()}` : 'No additional travel cost recorded',
            basePrice: o.basePrice || 0,
            fit: Number.isFinite(o.fit) ? o.fit : null,
            coverageStatus: o.coverageStatus,
            nearbyRequest: o.nearbyRequest,
            distanceKm: o.matchingDistanceKm,
            budgetRange: o.budgetRange,
            deadline: o.slaExpiresAt,
            interest: o.slaResponse,
            extendedService: o.extendedService || null,
            pendingChange: o.pendingChange || null,
          }));
          setOpportunities(mapped);
          if (mapped[0]) setExpanded(mapped[0].id);
        }
      } catch (err) {
        if (active) { setLoadError(err.message || 'Enquiry records are unavailable.'); setAccessLocked(err.status === 403 && err.data?.error === 'ACTIVATION_REQUIRED'); if (err.status === 403) setOpportunities([]); }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadLiveOpportunities();
    return () => { active = false; };
  }, [retry]);

  function handleOpenQuoteModal(opp) {
    setFeedback(null);
    setQuoteRequestKey(crypto.randomUUID());
    setQuoteModalOpp(opp);
    setBasePrice(opp.basePrice || 0);
    setTravelFee(Number(opp.travelCost?.replace(/[^0-9.]/g, '')) || 0);
    setEquipmentFee(0);
    setSetupFee(0);
    setAdditionalFee(0);
    setNotes('');
  }

  function openDeclineForm(opportunity) {
    setFeedback(null);
    setDeclineDraft({ id: opportunity.id, reason: '', error: '' });
  }

  async function declineOpportunity(event, opportunity) {
    event.preventDefault();
    if (declining || declineDraft?.id !== opportunity.id) return;
    const reason = declineDraft.reason.trim();
    if (!reason || reason.length > DECLINE_REASON_LIMIT) {
      setDeclineDraft({ ...declineDraft, error: 'Enter a reason of up to 500 characters.' });
      return;
    }
    setDeclining(true);
    try {
      await externalApi.call(`/vendor/opportunities/${opportunity.dbId}/decline`, { method: 'POST', body: { reason } });
      setOpportunities((rows) => rows.map((row) => row.id === opportunity.id ? { ...row, status: 'DECLINED' } : row));
      setDeclineDraft(null);
      setFeedback({ message: 'Enquiry declined. This status is saved.', error: false });
    } catch (error) {
      setDeclineDraft({ ...declineDraft, error: error.message });
    } finally {
      setDeclining(false);
    }
  }

  async function decidePendingChange(opportunity, decision) {
    if (decidingChangeId) return;
    setDecidingChangeId(`${opportunity.id}:${decision}`);
    try {
      const res = await externalApi.call(`/vendor/opportunities/${opportunity.dbId}/change-decision`, {
        method: 'POST',
        body: { decision },
      });
      const updated = res?.opportunity;
      setOpportunities((rows) =>
        rows.map((row) =>
          row.id !== opportunity.id
            ? row
            : {
                ...row,
                date: updated?.eventDate || row.date,
                guests: updated?.guestCount || row.guests,
                location: updated?.serviceLocation
                  ? `${updated.serviceLocation.address || ''} ${updated.serviceLocation.locality || updated.serviceLocation.city || 'Venue'}`.trim()
                  : row.location,
                capability: updated?.requiredCapability ?? row.capability,
                pendingChange: updated?.pendingChange || { ...(row.pendingChange || {}), status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED' },
              }
        )
      );
      setFeedback(
        decision === 'APPROVE'
          ? `Approved updated enquiry details for ${opportunity.service}. You can now send or revise your quote.`
          : `Declined customer change for ${opportunity.service}. Original enquiry terms remain active.`
      );
    } catch (err) {
      setFeedback(`Notice: ${err?.data?.message || err?.message || 'Could not record decision.'}`);
    } finally {
      setDecidingChangeId(null);
    }
  }

  async function handleSendQuote() {
    if (!quoteModalOpp) return;
    if (!quoteModalOpp.dbId) { setFeedback({ message: 'This enquiry is unavailable. Reload Enquiries before submitting an offer.', error: true }); return; }
    const amounts = [basePrice, travelFee, equipmentFee, setupFee, additionalFee].map(Number);
    if (amounts.some((amount) => !Number.isFinite(amount) || amount < 0) || amounts.reduce((sum, amount) => sum + amount, 0) <= 0) {
      setFeedback({ message: 'Add a valid positive quote total. Fees cannot be negative.', error: true });
      return;
    }
    setSubmitting(true);
    try {
      let replayed = false;
      const totalAmount = Number(basePrice) + Number(travelFee) + Number(equipmentFee) + Number(setupFee) + Number(additionalFee);
      if (quoteModalOpp.dbId) {
        const result = await externalApi.call('/quotes', {
          method: 'POST',
          body: {
            opportunityId: quoteModalOpp.dbId,
            requestKey: quoteRequestKey,
            expectedEnquiryUpdatedAt: quoteModalOpp.updatedAt,
            customerId: quoteModalOpp.customerId,
            vendorServiceId: quoteModalOpp.serviceId,
            serviceName: quoteModalOpp.service,
            eventDate: quoteModalOpp.date,
            serviceLocation: { address: quoteModalOpp.location },
            pricingBreakdown: {
              basePrice: Number(basePrice),
              travelFee: Number(travelFee),
              equipmentFee: Number(equipmentFee),
              setupFee: Number(setupFee),
              additionalFee: Number(additionalFee),
              totalAmount,
            },
            status: 'SUBMITTED',
            notes,
          },
        });
        if (!result?.ok || !result.quote?._id) throw new Error('The server did not confirm the saved quote. Review Quotes before trying again.');
        replayed = result.replayed === true;
      }
      setOpportunities((prev) =>
        prev.map((o) => (o.id === quoteModalOpp.id ? { ...o, status: 'Responded' } : o))
      );
      setFeedback({ message: replayed ? 'The existing quote was recovered. Open Quotes to review its current version and payment terms.' : `Offer of ₹${totalAmount.toLocaleString()} submitted for ${quoteModalOpp.service}. The customer can review the saved offer and its approved payment terms.`, error: false });
      setQuoteModalOpp(null);
    } catch (err) {
      setFeedback({ message: err.message, error: true });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Page
      title="Leads & CRM"
      sub="Review requirements, respond with context and prepare a linked quotation."
      action={
        <select aria-label="Filter enquiries by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-xl border border-gray-200 bg-white text-navy text-sm px-3 py-2.5">
          <option value="ALL">All enquiries</option>
          <option value="NEW">New</option>
          <option value="RESPONDED">Responded</option>
          <option value="DECLINED">Declined</option>
        </select>
      }
    >
      {feedback && (!quoteModalOpp || !feedback.error) && (
        <div role={feedback.error ? 'alert' : 'status'} className={`${feedback.error ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'} border rounded-2xl p-4 text-xs font-semibold mb-4 inline-flex items-center gap-2 w-full`}>
          {!feedback.error && <Icon name="check" size={16} className="text-emerald-600 shrink-0" />}
          <span>{feedback.message}</span>
        </div>
      )}
      {loadError && <div role={accessLocked ? 'status' : 'alert'} className={`mb-4 rounded-2xl border p-4 text-sm ${accessLocked ? 'border-primary/20 bg-primary-soft text-navy' : 'border-red-200 bg-red-50 text-red-800'}`}><strong className="block mb-1">{accessLocked ? 'Enquiries open after activation approval' : 'Enquiry records unavailable'}</strong>{loadError} {opportunities.length > 0 && 'Previously loaded records may be stale.'} {accessLocked && <Link to="/vendor/readiness" className="inline-flex items-center min-h-11 font-bold underline mr-3">Review readiness →</Link>}<button type="button" className="min-h-11 underline font-semibold" disabled={loading} onClick={() => setRetry(value => value + 1)}>Retry enquiry records</button></div>}

      <div className="space-y-4">
        {!loading && !loadError && opportunities.length > 0 && !opportunities.some((o) => statusFilter === 'ALL' || o.status.toUpperCase() === statusFilter) && <Card><p className="text-sm text-muted">No enquiries match this status.</p></Card>}
        {opportunities.filter((o) => statusFilter === 'ALL' || o.status.toUpperCase() === statusFilter).map((o) => (
          <Card key={o.id} className="!p-0 overflow-hidden border border-gray-100 hover:border-gray-200 transition">
            <button
              onClick={() => setExpanded(expanded === o.id ? null : o.id)}
              className="w-full flex items-center gap-3 p-4 sm:p-5 text-left hover:bg-gray-50/50 transition cursor-pointer"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-[15px] text-navy">👤 {o.customerName} · {o.eventType}</span>
                  <StatusChip status={o.status} />
                  {o.pendingChange?.status === 'PENDING' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 px-2.5 py-0.5 text-[10px] font-extrabold">
                      ⏳ Approval Required
                    </span>
                  )}
                  <span className="text-[10px] text-muted">{o.id} · {o.ago}</span>
                </div>
                <div className="text-xs text-muted mt-1 font-medium flex flex-wrap items-center gap-2">
                  <span>📅 {o.date}</span>
                  <span>·</span>
                  <span>📍 {o.location}</span>
                  <span>·</span>
                  <span>👥 {o.guests} guests</span>
                </div>
                <div className="mt-2 inline-flex items-center gap-1.5 bg-primary-soft/80 border border-primary/20 text-primary px-2.5 py-1 rounded-xl text-xs font-bold">
                  <span className="text-[10px] uppercase tracking-wide opacity-80">Requested Package:</span>
                  <span>{o.service}</span>
                </div>
                {o.coverageStatus === 'EXTENDED_SERVICE_REQUIRED' && (
                  <div className="mt-2 inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-1 rounded-xl text-xs font-bold">
                    <span>Extended Service:</span>
                    <span>{o.extendedService?.label || 'outside configured radius'}</span>
                  </div>
                )}
              </div>
              {o.fit != null && <div className="text-center shrink-0 ml-2">
                <div className="text-lg font-extrabold text-primary">{o.fit}%</div>
                <div className="text-[9px] text-muted font-bold uppercase">match</div>
              </div>}
              <Icon
                name="chevronDown"
                size={16}
                className={`text-muted transition-transform duration-200 shrink-0 ${expanded === o.id ? 'rotate-180' : ''}`}
              />
            </button>

            {expanded === o.id && (
              <div className="border-t border-gray-100 p-4 sm:p-5 bg-gray-50/30">
                {o.nearbyRequest && <div className="rounded-xl border border-primary/15 bg-primary-soft p-4 mb-4 text-xs space-y-2"><strong className="block text-primary">Nearby customer request</strong><p>{o.distanceKm ?? 'Unknown'} km straight-line · Budget {o.budgetRange?.min==null?'Not specified':`₹${o.budgetRange.min.toLocaleString('en-IN')}`} – {o.budgetRange?.max==null?'Not specified':`₹${o.budgetRange.max.toLocaleString('en-IN')}`}</p><p>Respond by {o.deadline?new Date(o.deadline).toLocaleString():'Deadline unavailable'}. Customer contact and exact venue remain private.</p>{o.interest==='PENDING'&&!['EXPIRED','DECLINED'].includes(o.status)&&<button className="min-h-11 rounded-xl bg-primary text-white px-4" disabled={submitting} onClick={async()=>{setSubmitting(true);try{await externalApi.call(`/vendor/nearby/opportunities/${o.dbId}/respond`,{method:'POST',body:{response:'ACCEPT'}});setFeedback({message:'Interest recorded. Submit a quotation next; this is not a booking.'});setRetry(n=>n+1);}catch(e){setFeedback({message:e.data?.message||e.message,error:true});}finally{setSubmitting(false);}}}>Accept enquiry / interested</button>}{o.interest==='CAN_EXECUTE'&&<p>Interest recorded. A quotation and verified payment are still required.</p>}</div>}
                {o.pendingChange?.status === 'PENDING' && (
                  <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div>
                        <div className="text-xs font-extrabold text-amber-950">
                          ⏳ Customer Changed Enquiry Details — Vendor Approval Required
                        </div>
                        <p className="text-[11px] text-amber-900 mt-0.5">
                          Approve these changes only if your pricing and availability still hold, or decline / revise your quote so you do not take a loss.
                        </p>
                      </div>
                    </div>
                    {Array.isArray(o.pendingChange.fields) && o.pendingChange.fields.length > 0 && (
                      <div className="grid sm:grid-cols-2 gap-2 text-xs">
                        {o.pendingChange.fields.map((f) => (
                          <div key={f.field} className="rounded-xl bg-white/90 border border-amber-200 px-3 py-2">
                            <div className="text-[10px] font-extrabold uppercase tracking-wide text-amber-800">{f.label}</div>
                            <div className="mt-0.5 font-semibold text-navy">
                              <span className="line-through text-muted mr-1.5">{f.fromValue || '—'}</span>
                              <span className="text-amber-950">→ {f.toValue || '—'}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={Boolean(decidingChangeId)}
                        onClick={() => decidePendingChange(o, 'APPROVE')}
                        className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2 transition cursor-pointer disabled:opacity-50"
                      >
                        {decidingChangeId === `${o.id}:APPROVE` ? 'Approving…' : '✓ Approve Change'}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(decidingChangeId)}
                        onClick={() => decidePendingChange(o, 'REJECT')}
                        className="rounded-xl border border-red-300 bg-white hover:bg-red-50 text-red-700 text-xs font-bold px-4 py-2 transition cursor-pointer disabled:opacity-50"
                      >
                        {decidingChangeId === `${o.id}:REJECT` ? 'Declining…' : '✕ Decline Change'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenQuoteModal(o)}
                        className="rounded-xl border border-primary/30 bg-white hover:bg-primary-soft text-primary text-xs font-bold px-4 py-2 transition cursor-pointer"
                      >
                        Revise / Send Quote
                      </button>
                    </div>
                  </div>
                )}
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {[
                    ['Customer Name', o.customerName],
                    ['Event & Date', `${o.eventType} (${o.date})`],
                    ['Requested Package', o.service],
                    ...(o.capability ? [['Required capability', o.capability]] : []),
                    ['Coverage', o.coverage],
                    ['Availability', o.availability],
                    ['Estimated travel', o.travel],
                    ['Base price', o.basePrice ? `₹${Number(o.basePrice).toLocaleString('en-IN')}` : 'As quoted'],
                    ['Travel cost', o.travelCost],
                    ...(o.coverageStatus === 'EXTENDED_SERVICE_REQUIRED'
                      ? [
                          ['Normal radius', `${o.extendedService?.configuredRadiusKm || 'Configured'} km`],
                          ['Extended requirement', 'Vendor must explicitly confirm distance, logistics, and final cost'],
                        ]
                      : []),
                    ['Guest count', `${o.guests} guests`],
                  ].map(([k, v]) => (
                    <div key={k} className="bg-white border border-gray-100 rounded-xl p-3 shadow-xs">
                      <div className="text-muted text-[10px] uppercase tracking-wide font-extrabold">{k}</div>
                      <div className="font-bold text-navy mt-1 truncate">{v}</div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-gray-100">
                  {['DECLINED', 'EXPIRED'].includes(o.status) ? <><span className="text-xs text-muted">This enquiry is {o.status.toLowerCase()}.</span>{o.hasQuote && <button type="button" onClick={() => navigate('/vendor/quotes')} className="min-h-11 text-xs font-semibold text-primary underline">Review existing quotes</button>}</> : o.hasQuote !== false || ['Responded', 'RESPONDED', 'Submitted', 'SUBMITTED', 'APPROVED', 'Quote Sent'].includes(o.status) ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-extrabold px-4 py-2.5 shadow-2xs">
                        <Icon name="check" size={14} className="text-emerald-600" />
                        <span>{o.hasQuote ? o.quoteStatus === 'DRAFT' ? 'Draft saved' : 'Quote on record' : o.hasQuote === false ? 'Response recorded' : 'Quote records need refresh'}</span>
                      </span>
                      <button
                        onClick={() => o.hasQuote === false ? handleOpenQuoteModal(o) : navigate('/vendor/quotes')}
                        className="rounded-xl border border-primary/30 text-primary bg-primary-soft hover:bg-primary-soft/80 text-xs font-bold px-4 py-2.5 transition cursor-pointer"
                      >
                        {o.hasQuote === false ? 'Prepare quote' : 'Review existing quotes'}
                      </button>
                      <button
                        type="button" onClick={() => openEnquiryChat(o)} disabled={openingChat}
                        className="rounded-xl border border-gray-200 text-xs font-semibold px-4 py-2.5 hover:bg-lavender transition flex items-center gap-1.5 text-navy"
                      >
                        <Icon name="message" size={13} className="text-primary" />
                        <span>Vendor Chat</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => handleOpenQuoteModal(o)}
                        className="rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold px-5 py-2.5 transition shadow-sm cursor-pointer"
                      >
                        Respond & Quote
                      </button>
                      <button type="button" onClick={() => openEnquiryChat(o)} disabled={openingChat} className="rounded-xl border border-gray-200 text-xs font-semibold px-5 py-2.5 hover:bg-lavender transition cursor-pointer disabled:opacity-50">
                        Ask a question
                      </button>
                      <button
                        type="button"
                        disabled={declining}
                        aria-expanded={declineDraft?.id === o.id}
                        onClick={() => declineDraft?.id === o.id ? setDeclineDraft(null) : openDeclineForm(o)}
                        className="rounded-xl text-sm font-semibold px-4 py-2.5 text-muted hover:text-red-500 transition cursor-pointer disabled:opacity-50"
                      >
                        Decline
                      </button>
                    </>
                  )}
                </div>
                {declineDraft?.id === o.id && (
                  <form onSubmit={(event) => declineOpportunity(event, o)} className="mt-3 w-full max-w-xl rounded-xl border border-gray-200 bg-white p-4">
                    <label htmlFor={`decline-reason-${o.id}`} className="block text-sm font-bold text-navy">
                      Reason for declining (required)
                    </label>
                    <p id={`decline-help-${o.id}`} className="mt-1 text-sm text-muted">Enter up to {DECLINE_REASON_LIMIT} characters.</p>
                    <textarea
                      id={`decline-reason-${o.id}`}
                      aria-describedby={`decline-help-${o.id}`}
                      aria-invalid={Boolean(declineDraft.error)}
                      autoFocus
                      required
                      rows={3}
                      maxLength={DECLINE_REASON_LIMIT}
                      value={declineDraft.reason}
                      onChange={(event) => setDeclineDraft({ ...declineDraft, reason: event.target.value, error: '' })}
                      disabled={declining}
                      placeholder="e.g. Unavailable on the event date"
                      className="mt-2 block w-full rounded-xl border border-gray-200 bg-lavender/60 px-3 py-2 text-base text-navy outline-none focus:border-primary"
                    />
                    {declineDraft.error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-300">{declineDraft.error}</p>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => setDeclineDraft(null)} disabled={declining} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-navy disabled:opacity-50">
                        Cancel
                      </button>
                      <button type="submit" disabled={declining} className="rounded-xl bg-red-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50">
                        {declining ? 'Saving…' : 'Confirm decline'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </Card>
        ))}

        {loading && opportunities.length === 0 && (
          Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-slate-200/80 animate-pulse" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-44 bg-slate-200/80 animate-pulse rounded-full" />
                    <div className="h-3 w-32 bg-slate-200/50 animate-pulse rounded-full" />
                  </div>
                </div>
                <div className="h-6 w-24 bg-slate-200/60 animate-pulse rounded-full" />
              </div>
              <div className="h-12 bg-slate-100/70 rounded-xl animate-pulse" />
              <div className="flex justify-between items-center pt-2 border-t border-gray-100">
                <div className="h-3 w-28 bg-slate-200/60 animate-pulse rounded-full" />
                <div className="h-8 w-28 bg-slate-200/70 animate-pulse rounded-xl" />
              </div>
            </Card>
          ))
        )}

        {opportunities.length === 0 && !loading && !loadError && (
          <Card className="text-center py-12 px-6">
            <div className="w-14 h-14 rounded-2xl bg-primary-soft text-primary grid place-items-center mx-auto mb-3 shadow-xs">
              <Icon name="message" size={26} />
            </div>
            <h3 className="text-base font-extrabold text-navy">No Enquiries Yet</h3>
            <p className="text-xs text-muted max-w-md mx-auto mt-1 leading-relaxed">
              When clients submit event requirements matching your category, verified coverage, and calendar availability, new pre-qualified leads will appear here with instant quotation tools.
            </p>
          </Card>
        )}
      </div>

      {/* Quote Submission Modal */}
      {quoteModalOpp && (
        <div className="vendor-modal-backdrop animate-fade">
          <div className="vendor-modal-panel max-w-md p-4 sm:p-6 space-y-4">
            {feedback?.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{feedback.message}</p>}
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-base font-extrabold text-navy">Send Customer Offer</h2>
                <p className="text-xs text-muted">{quoteModalOpp.service} · {quoteModalOpp.date}</p>
              </div>
              <button
                onClick={() => setQuoteModalOpp(null)}
                className="w-8 h-8 rounded-full bg-lavender text-ink/70 hover:text-ink grid place-items-center transition"
                aria-label="Close"
                disabled={submitting}
              >
                <Icon name="close" size={14} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-muted font-semibold mb-1">Your price for this quote (₹)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={basePrice}
                  disabled={submitting}
                  onChange={(e) => setBasePrice(e.target.value)}
                  className="w-full bg-lavender/60 border border-gray-200 rounded-xl px-3.5 py-2.5 font-bold text-navy outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-muted font-semibold mb-1">Travel & logistics (₹)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={travelFee}
                  disabled={submitting}
                  onChange={(e) => setTravelFee(e.target.value)}
                  className="w-full bg-lavender/60 border border-gray-200 rounded-xl px-3.5 py-2.5 font-bold text-navy outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  ['Equipment', equipmentFee, setEquipmentFee],
                  ['Setup', setupFee, setSetupFee],
                  ['Other', additionalFee, setAdditionalFee],
                ].map(([label, value, setter]) => (
                  <div key={label}>
                    <label className="block text-muted font-semibold mb-1">{label} (₹)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={value}
                      disabled={submitting}
                      onChange={(e) => setter(e.target.value)}
                      className="w-full bg-lavender/60 border border-gray-200 rounded-xl px-3 py-2.5 font-bold text-navy outline-none focus:border-primary"
                    />
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-2xl bg-primary-soft/60 border border-primary/20 flex justify-between items-baseline">
                <span className="font-extrabold text-navy">Customer quote total</span>
                <span className="font-extrabold text-lg text-primary">
                  ₹{(Number(basePrice) + Number(travelFee) + Number(equipmentFee) + Number(setupFee) + Number(additionalFee)).toLocaleString()}
                </span>
              </div>
              <p className="p-3 rounded-2xl bg-emerald-50 border border-emerald-100 text-xs text-emerald-800">Reservation payment terms follow the approved policy saved with the submitted offer. Review that offer before collecting payment.</p>

              <div>
                <VendorMessageField value={notes} onChange={setNotes} context={{ type: 'opportunity', id: quoteModalOpp.dbId }} label="Message with this quote (optional)" placeholder={`e.g. Offer includes ${quoteModalOpp.service}. Add your inclusions, timing and any conditions.`} disabled={submitting} />
              </div>
              {modalError && (
                <p role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700">
                  {modalError}
                </p>
              )}
            </div>

            <div className="vendor-modal-actions pt-2 flex gap-3">
              <button
                onClick={() => setQuoteModalOpp(null)}
                disabled={submitting}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-muted"
              >
                Cancel
              </button>
              <button
                onClick={handleSendQuote}
                disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark shadow-md shadow-primary/25"
              >
                {submitting ? 'Sending...' : 'Send Offer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
