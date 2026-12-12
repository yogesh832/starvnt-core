import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bot,
  Briefcase,
  Check,
  KeyRound,
  Lock,
  Mail,
  Plus,
  Send,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { apiRequest, formatMinorCurrency, type EventRegistrationRow } from '../lib/api';
import { trackCheckoutStarted, trackLead, trackPurchase } from '../analytics/analytics';

interface EventEnterpriseTabsProps {
  eventId: string;
  token: string | null;
  activeTab: 'commerce' | 'ops' | 'aura';
  registrations: EventRegistrationRow[];
  onRefreshEvent: () => Promise<void>;
  onNotice: (msg: string, isError?: boolean) => void;
}

interface ServiceItem {
  id: string;
  key: string;
  name: string;
  categoryKey: string;
  description: string;
  basePriceMinor: number;
  currency: string;
  workspaceKey: string;
  verifiedVendors: Array<{
    vendorServiceId: string;
    startingPriceMinor: number;
    currency: string;
    vendor: { id: string; businessName: string; city: string };
  }>;
}

interface CommercePayload {
  enquiries: Array<{
    id: string;
    brief: string;
    budgetMinor: number | null;
    status: string;
    createdAt: string;
    service: { id: string; name: string; categoryKey: string };
    vendor: { id: string; businessName: string; city: string } | null;
  }>;
  quotations: Array<{
    id: string;
    currentVersion: number;
    totalMinor: number;
    currency: string;
    status: string;
    vendor: { id: string; businessName: string; city: string };
    enquiry: { id: string; brief: string; service: { name: string; categoryKey: string } };
    revisions: Array<{ versionNum: number; lineItems: Array<{ label: string; amountMinor: number }>; terms: string }>;
  }>;
  bookings: Array<{
    id: string;
    status: string;
    agreedTotalMinor: number;
    currency: string;
    confirmedAt: string | null;
    vendor: { id: string; businessName: string };
    service: { id: string; name: string; categoryKey: string; workspaceKey: string };
    orders: Array<{ id: string; orderNumber: string; amountMinor: number; status: string }>;
    entitlements: Array<{ id: string; workspaceKey: string; status: string }>;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    amountMinor: number;
    currency: string;
    status: string;
    payments: Array<{ id: string; provider: string; providerRef: string; amountMinor: number; status: string }>;
    refunds: Array<{ id: string; amountMinor: number; reason: string; status: string }>;
  }>;
  entitlements: {
    invitationsAndRsvpUnlocked: true;
    policySummary: string;
    workspaces: Array<{
      serviceCategoryKey: string;
      workspaceKey: string;
      label: string;
      description: string;
      unlocked: boolean;
      bookingId: string | null;
      policyNote: string;
    }>;
  };
}

interface IncidentRow {
  id: string;
  title: string;
  description: string;
  severity: string;
  status: string;
  resolutionNotes: string;
  createdAt: string;
}

interface PassTokenRow {
  id: string;
  registrationId: string;
  signedCode: string;
  status: string;
  issuedAt: string;
  usedAt: string | null;
  overrideReason: string;
}

interface CampaignRow {
  id: string;
  name: string;
  channel: string;
  targetGroup: string;
  body: string;
  status: string;
  sentCount: number;
  deliveries: Array<{ id: string; recipient: string; status: string; detail: string }>;
}

interface AuraPayload {
  conversations: Array<{
    id: string;
    title: string;
    messages: Array<{ id: string; role: string; content: string; createdAt: string }>;
  }>;
  proposals: Array<{
    id: string;
    actionType: string;
    title: string;
    summary: string;
    riskLevel: string;
    payload: Record<string, unknown>;
    status: string;
    createdAt: string;
  }>;
  actions: Array<{
    id: string;
    actionType: string;
    status: string;
    output: Record<string, unknown>;
    createdAt: string;
  }>;
}

export function EventEnterpriseTabs({
  eventId,
  token,
  activeTab,
  registrations,
  onRefreshEvent,
  onNotice,
}: EventEnterpriseTabsProps) {
  // Commerce state
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [commerce, setCommerce] = useState<CommercePayload | null>(null);
  const [enqServiceId, setEnqServiceId] = useState('');
  const [enqVendorId, setEnqVendorId] = useState('');
  const [enqBudgetMajor, setEnqBudgetMajor] = useState('');
  const [enqBrief, setEnqBrief] = useState('');

  // Operations, passes & campaigns state
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [passes, setPasses] = useState<PassTokenRow[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [incForm, setIncForm] = useState({ title: '', severity: 'MEDIUM', description: '' });
  const [verifyCode, setVerifyCode] = useState('');
  const [overrideMode, setOverrideMode] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [campForm, setCampForm] = useState({ name: '', channel: 'WHATSAPP', targetGroup: 'ALL', body: '' });

  // AURA+ state
  const [aura, setAura] = useState<AuraPayload | null>(null);
  const [auraInput, setAuraInput] = useState('');
  const [auraBusy, setAuraBusy] = useState(false);
  const [quickPropTitle, setQuickPropTitle] = useState('');
  const [quickPropType, setQuickPropType] = useState<'ADD_TASK' | 'ADD_SCHEDULE_ITEM' | 'CREATE_CAMPAIGN_DRAFT'>('ADD_TASK');

  const loadCommerce = useCallback(async () => {
    const [sRes, cRes] = await Promise.all([
      apiRequest<{ services: ServiceItem[] }>('/api/v1/services', { token }),
      apiRequest<CommercePayload>(`/api/v1/events/${eventId}/commerce`, { token }),
    ]);
    if (sRes.ok && sRes.data) setServices(sRes.data.services);
    if (cRes.ok && cRes.data) {
      setCommerce(cRes.data);
      // Track ONLY confirmed PAID vendor booking orders (deduplicated by orderNumber)
      for (const booking of cRes.data.bookings) {
        for (const ord of booking.orders) {
          if (ord.status === 'PAID' && ord.amountMinor > 0) {
            trackPurchase({
              transaction_id: ord.orderNumber,
              value: ord.amountMinor / 100,
              currency: booking.currency || 'INR',
              service_name: booking.service.name,
              payment_verified: true,
            });
          }
        }
      }
    }
  }, [eventId, token]);

  const loadOps = useCallback(async () => {
    const [iRes, pRes, cRes] = await Promise.all([
      apiRequest<{ incidents: IncidentRow[] }>(`/api/v1/events/${eventId}/incidents`, { token }),
      apiRequest<{ passes: PassTokenRow[] }>(`/api/v1/events/${eventId}/passes`, { token }),
      apiRequest<{ campaigns: CampaignRow[] }>(`/api/v1/events/${eventId}/campaigns`, { token }),
    ]);
    if (iRes.ok && iRes.data) setIncidents(iRes.data.incidents);
    if (pRes.ok && pRes.data) setPasses(pRes.data.passes);
    if (cRes.ok && cRes.data) setCampaigns(cRes.data.campaigns);
  }, [eventId, token]);

  const loadAura = useCallback(async () => {
    const res = await apiRequest<AuraPayload>(`/api/v1/events/${eventId}/aura`, { token });
    if (res.ok && res.data) setAura(res.data);
  }, [eventId, token]);

  useEffect(() => {
    if (activeTab === 'commerce') void loadCommerce();
    if (activeTab === 'ops') void loadOps();
    if (activeTab === 'aura') void loadAura();
  }, [activeTab, loadCommerce, loadOps, loadAura]);

  async function submitEnquiry(e: FormEvent) {
    e.preventDefault();
    if (!enqServiceId || !enqBrief.trim()) return;
    const matchedService = services.find((s) => s.id === enqServiceId);
    const budgetMajor = enqBudgetMajor ? Number(enqBudgetMajor) : undefined;
    const res = await apiRequest(`/api/v1/events/${eventId}/enquiries`, {
      method: 'POST',
      token,
      body: {
        serviceId: enqServiceId,
        vendorId: enqVendorId || null,
        brief: enqBrief.trim(),
        budgetMinor: enqBudgetMajor ? Math.round(Number(enqBudgetMajor) * 100) : null,
      },
    });
    if (!res.ok) return onNotice(res.error?.message || 'Unable to submit enquiry.', true);
    trackLead({
      lead_type: 'vendor_service_enquiry',
      service_name: matchedService?.name,
      service_id: enqServiceId,
      vendor_id: enqVendorId || undefined,
      value: budgetMajor && budgetMajor > 0 ? budgetMajor : undefined,
      currency: matchedService?.currency || 'INR',
    });
    setEnqBrief('');
    setEnqBudgetMajor('');
    onNotice('Service enquiry submitted to verified marketplace.');
    await loadCommerce();
  }

  async function acceptQuotation(quotationId: string) {
    const matchedQuote = commerce?.quotations.find((q) => q.id === quotationId);
    const res = await apiRequest<{ order: { orderNumber: string }; entitlement: { workspaceKey: string | null } }>(
      `/api/v1/events/${eventId}/quotations/${quotationId}/accept`,
      { method: 'POST', token }
    );
    if (!res.ok || !res.data) return onNotice(res.error?.message || 'Unable to accept quotation.', true);
    if (matchedQuote && matchedQuote.totalMinor > 0) {
      trackCheckoutStarted({
        order_number: res.data.order.orderNumber,
        service_name: matchedQuote.enquiry.service.name,
        value: matchedQuote.totalMinor / 100,
        currency: matchedQuote.currency || 'INR',
      });
    }
    onNotice(
      `Booking confirmed (${res.data.order.orderNumber}). Workspace ${res.data.entitlement.workspaceKey || ''} unlocked.`
    );
    await loadCommerce();
  }

  async function cancelBooking(bookingId: string) {
    const res = await apiRequest(`/api/v1/events/${eventId}/bookings/${bookingId}/cancel`, {
      method: 'POST',
      token,
      body: { reason: 'Cancelled from Event Studio' },
    });
    if (!res.ok) return onNotice(res.error?.message || 'Cancel failed.', true);
    onNotice('Booking cancelled and scoped workspace entitlement revoked. Invitations & RSVP remain active.');
    await loadCommerce();
  }

  async function sendAuraMessage(e: FormEvent) {
    e.preventDefault();
    if (!auraInput.trim()) return;
    setAuraBusy(true);
    const res = await apiRequest<{ reply: string; proposals: unknown[] }>(`/api/v1/events/${eventId}/aura/chat`, {
      method: 'POST',
      token,
      body: { message: auraInput.trim(), conversationId: aura?.conversations[0]?.id },
    });
    setAuraBusy(false);
    if (!res.ok) return onNotice(res.error?.message || 'AURA+ request failed.', true);
    setAuraInput('');
    onNotice(`AURA+ replied with ${res.data?.proposals.length || 0} proposal(s) awaiting your approval.`);
    await loadAura();
  }

  async function createManualProposal(e: FormEvent) {
    e.preventDefault();
    if (!quickPropTitle.trim()) return;
    const payload =
      quickPropType === 'ADD_TASK'
        ? { title: quickPropTitle.trim(), assignee: 'Event Host' }
        : quickPropType === 'ADD_SCHEDULE_ITEM'
          ? { titleEn: quickPropTitle.trim(), descriptionEn: 'Proposed via AURA+ Command Center' }
          : { name: quickPropTitle.trim(), channel: 'WHATSAPP', targetGroup: 'ALL', body: `Update for ${quickPropTitle.trim()}` };
    const res = await apiRequest(`/api/v1/events/${eventId}/aura/proposals`, {
      method: 'POST',
      token,
      body: {
        actionType: quickPropType,
        title: quickPropTitle.trim(),
        summary: `Queued ${quickPropType} for explicit host approval`,
        riskLevel: quickPropType === 'CREATE_CAMPAIGN_DRAFT' ? 'MEDIUM' : 'LOW',
        payload,
      },
    });
    if (!res.ok) return onNotice(res.error?.message || 'Unable to queue proposal.', true);
    setQuickPropTitle('');
    onNotice('Structured proposal queued for explicit approval.');
    await loadAura();
  }

  async function approveProposal(proposalId: string) {
    const res = await apiRequest(`/api/v1/events/${eventId}/aura/proposals/${proposalId}/approve`, {
      method: 'POST',
      token,
    });
    if (!res.ok) return onNotice(res.error?.message || 'Approval execution failed.', true);
    onNotice('Proposal approved and executed through Core API.');
    await Promise.all([loadAura(), onRefreshEvent()]);
  }

  async function rejectProposal(proposalId: string) {
    const res = await apiRequest(`/api/v1/events/${eventId}/aura/proposals/${proposalId}/reject`, {
      method: 'POST',
      token,
    });
    if (res.ok) {
      onNotice('Proposal rejected.');
      await loadAura();
    }
  }

  if (activeTab === 'commerce') {
    const selectedService = services.find((s) => s.id === enqServiceId);
    return (
      <div className="space-y-6">
        {/* Entitlement Matrix */}
        <div className="sv-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--sv-ink)]">Booking-Based Service Access &amp; Entitlements</h3>
              <p className="text-xs text-[var(--sv-ink-muted)]">
                {commerce?.entitlements.policySummary ||
                  'Invitations and RSVP stay unlocked; vendor coordination workspaces unlock automatically on confirmed booking.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <ShieldCheck className="h-4 w-4" /> Invitations &amp; RSVP Unlocked
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(commerce?.entitlements.workspaces || []).map((w) => (
              <div key={w.workspaceKey} className="rounded-md border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--sv-ink)]">{w.label}</span>
                  {w.unlocked ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <Unlock className="h-3.5 w-3.5" /> Unlocked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[var(--sv-ink-muted)]">
                      <Lock className="h-3.5 w-3.5" /> Locked
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-[var(--sv-ink-muted)]">{w.policyNote}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Service Enquiry Form */}
        <div className="sv-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
            <Briefcase className="h-4 w-4 text-[#C6A64F]" /> Request Service Quote from Verified Vendors
          </div>
          {services.length === 0 ? (
            <div className="rounded-md border border-[var(--sv-border-subtle)] p-5 text-xs text-[var(--sv-ink-muted)]">
              No catalog services have been published by Super Admin yet. Add services in Admin OS → Services Catalog and verify real Vendor partners to enable quotes.
            </div>
          ) : (
            <form onSubmit={submitEnquiry} className="grid gap-3 sm:grid-cols-2">
              <select
                className="sv-input"
                required
                value={enqServiceId}
                onChange={(e) => {
                  setEnqServiceId(e.target.value);
                  setEnqVendorId('');
                }}
              >
                <option value="">Select service category...</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.verifiedVendors.length} verified vendor{s.verifiedVendors.length === 1 ? '' : 's'})
                  </option>
                ))}
              </select>
              <select className="sv-input" value={enqVendorId} onChange={(e) => setEnqVendorId(e.target.value)}>
                <option value="">Open enquiry to all verified vendors in service</option>
                {(selectedService?.verifiedVendors || []).map((vv) => (
                  <option key={vv.vendor.id} value={vv.vendor.id}>
                    {vv.vendor.businessName} · {vv.vendor.city || 'India'} (From{' '}
                    {formatMinorCurrency(vv.startingPriceMinor, vv.currency)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                className="sv-input font-mono tabular-nums"
                placeholder="Target budget in INR (optional)"
                value={enqBudgetMajor}
                onChange={(e) => setEnqBudgetMajor(e.target.value)}
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F]"
              >
                <Plus className="h-3.5 w-3.5" /> Submit Service Enquiry
              </button>
              <textarea
                rows={2}
                required
                minLength={5}
                className="sv-input sm:col-span-2"
                placeholder="Describe event dates, expected guest count, venue, and service requirements..."
                value={enqBrief}
                onChange={(e) => setEnqBrief(e.target.value)}
              />
            </form>
          )}
        </div>

        {/* Quotations & Bookings */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="sv-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--sv-ink)]">
              Vendor Quotations ({commerce?.quotations.length || 0})
            </h3>
            {!commerce || commerce.quotations.length === 0 ? (
              <p className="text-xs text-[var(--sv-ink-muted)]">No vendor quotations received yet.</p>
            ) : (
              <div className="divide-y divide-[var(--sv-border-subtle)]">
                {commerce.quotations.map((q) => (
                  <div key={q.id} className="py-3 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--sv-ink)]">
                        {q.vendor.businessName} · {q.enquiry.service.name}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#C6A64F]">
                        {formatMinorCurrency(q.totalMinor, q.currency)}
                      </span>
                    </div>
                    <div className="text-[var(--sv-ink-muted)]">
                      Version v{q.currentVersion} · Status {q.status}
                    </div>
                    {['SENT', 'REVISED'].includes(q.status) && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void acceptQuotation(q.id)}
                          className="rounded bg-emerald-600/20 px-3 py-1 text-emerald-300 hover:bg-emerald-600/30"
                        >
                          Accept &amp; Confirm Booking
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/v1/events/${eventId}/quotations/${q.id}/reject`, { method: 'POST', token });
                            await loadCommerce();
                          }}
                          className="rounded bg-red-600/20 px-3 py-1 text-red-300"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="sv-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--sv-ink)]">
              Bookings &amp; Orders ({commerce?.bookings.length || 0})
            </h3>
            {!commerce || commerce.bookings.length === 0 ? (
              <p className="text-xs text-[var(--sv-ink-muted)]">No bookings confirmed yet.</p>
            ) : (
              <div className="divide-y divide-[var(--sv-border-subtle)]">
                {commerce.bookings.map((b) => (
                  <div key={b.id} className="py-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--sv-ink)]">
                        {b.service.name} · {b.vendor.businessName}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[var(--sv-ink)]">
                        {formatMinorCurrency(b.agreedTotalMinor, b.currency)}
                      </span>
                    </div>
                    <div className="text-[var(--sv-ink-muted)]">
                      Booking {b.status} · Orders{' '}
                      {b.orders.map((o) => `${o.orderNumber} (${o.status})`).join(', ') || 'None'}
                    </div>
                    {b.status === 'CONFIRMED' && (
                      <button
                        type="button"
                        onClick={() => void cancelBooking(b.id)}
                        className="text-[11px] text-red-400 hover:underline"
                      >
                        Cancel Booking &amp; Revoke Workspace
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'ops') {
    return (
      <div className="space-y-6">
        {/* Signed Pass Verification & Issuance */}
        <div className="sv-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
            <KeyRound className="h-4 w-4 text-[#C6A64F]" /> Signed Revocable Pass Tokens &amp; Check-In Desk
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              className="sv-input font-mono tabular-nums sm:col-span-2"
              placeholder="Scan or paste signed pass code (SVP-...)"
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
            />
            <button
              type="button"
              onClick={async () => {
                if (!verifyCode.trim()) return;
                const res = await apiRequest(`/api/v1/events/${eventId}/passes/verify`, {
                  method: 'POST',
                  token,
                  body: { signedCode: verifyCode.trim(), manualOverride: overrideMode, overrideReason },
                });
                if (!res.ok) return onNotice(res.error?.message || 'Pass verification failed.', true);
                setVerifyCode('');
                setOverrideReason('');
                onNotice('Signed pass verified and checked in.');
                await Promise.all([loadOps(), onRefreshEvent()]);
              }}
              className="rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F]"
            >
              Verify &amp; Check In
            </button>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--sv-ink-muted)] sm:col-span-1">
              <input type="checkbox" checked={overrideMode} onChange={(e) => setOverrideMode(e.target.checked)} />
              Audited manual override
            </label>
            {overrideMode && (
              <input
                className="sv-input sm:col-span-2"
                placeholder="Required audit reason for manual check-in override"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
              />
            )}
          </div>

          {registrations.length > 0 && (
            <div className="border-t border-[var(--sv-border-subtle)] pt-3">
              <div className="mb-2 text-xs font-medium text-[var(--sv-ink-muted)]">Issue Signed Pass for Confirmed Registrations</div>
              <div className="flex flex-wrap gap-2">
                {registrations.slice(0, 8).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{ pass: PassTokenRow }>(`/api/v1/events/${eventId}/passes/issue`, {
                        method: 'POST',
                        token,
                        body: { registrationId: r.id },
                      });
                      if (res.ok && res.data) {
                        onNotice(`Issued signed pass ${res.data.pass.signedCode} for ${r.guestName}`);
                        await loadOps();
                      }
                    }}
                    className="rounded border border-[var(--sv-border-subtle)] px-2.5 py-1 text-xs text-[var(--sv-ink)] hover:border-[#C6A64F]"
                  >
                    Issue for {r.guestName}
                  </button>
                ))}
              </div>
            </div>
          )}

          {passes.length > 0 && (
            <div className="divide-y divide-[var(--sv-border-subtle)] border-t border-[var(--sv-border-subtle)] text-xs">
              {passes.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2">
                  <div>
                    <span className="font-mono tabular-nums font-semibold text-[#C6A64F]">{p.signedCode}</span>
                    <span className="ml-2 text-[var(--sv-ink-muted)]">· {p.status}</span>
                    {p.overrideReason && <span className="ml-2 text-amber-400">· Override: {p.overrideReason}</span>}
                  </div>
                  {p.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/v1/events/${eventId}/passes/${p.id}/revoke`, { method: 'POST', token });
                        await loadOps();
                      }}
                      className="text-red-400 hover:underline"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Day-Of Incidents */}
        <div className="sv-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
            <AlertTriangle className="h-4 w-4 text-amber-400" /> Day-Of Event Incidents Log
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!incForm.title.trim()) return;
              const res = await apiRequest(`/api/v1/events/${eventId}/incidents`, {
                method: 'POST',
                token,
                body: incForm,
              });
              if (res.ok) {
                setIncForm({ title: '', severity: 'MEDIUM', description: '' });
                await loadOps();
              }
            }}
            className="grid gap-3 sm:grid-cols-3"
          >
            <input
              className="sv-input sm:col-span-2"
              required
              placeholder="Incident summary (e.g. AV wireless mic interference in Hall B)"
              value={incForm.title}
              onChange={(e) => setIncForm({ ...incForm, title: e.target.value })}
            />
            <select
              className="sv-input"
              value={incForm.severity}
              onChange={(e) => setIncForm({ ...incForm, severity: e.target.value })}
            >
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
            <button type="submit" className="rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] sm:col-span-3">
              Log Operational Incident
            </button>
          </form>

          <div className="divide-y divide-[var(--sv-border-subtle)] border-t border-[var(--sv-border-subtle)] text-xs">
            {incidents.length === 0 ? (
              <div className="py-4 text-[var(--sv-ink-muted)]">No operational incidents logged.</div>
            ) : (
              incidents.map((inc) => (
                <div key={inc.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <div className="font-semibold text-[var(--sv-ink)]">{inc.title}</div>
                    <div className="text-[var(--sv-ink-muted)]">
                      Severity {inc.severity} · Status {inc.status} · {new Date(inc.createdAt).toLocaleString()}
                    </div>
                  </div>
                  {inc.status !== 'RESOLVED' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/v1/events/${eventId}/incidents/${inc.id}`, {
                          method: 'PATCH',
                          token,
                          body: { status: 'RESOLVED', resolutionNotes: 'Resolved by event team' },
                        });
                        await loadOps();
                      }}
                      className="rounded border border-emerald-500/40 px-2.5 py-1 text-emerald-300"
                    >
                      Mark Resolved
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Communication Campaigns */}
        <div className="sv-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
            <Mail className="h-4 w-4 text-[#C6A64F]" /> Guest Communication Campaigns
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!campForm.name.trim() || !campForm.body.trim()) return;
              const res = await apiRequest(`/api/v1/events/${eventId}/campaigns`, {
                method: 'POST',
                token,
                body: campForm,
              });
              if (res.ok) {
                setCampForm({ name: '', channel: 'WHATSAPP', targetGroup: 'ALL', body: '' });
                onNotice('Campaign draft created.');
                await loadOps();
              }
            }}
            className="grid gap-3 sm:grid-cols-3"
          >
            <input
              className="sv-input"
              required
              placeholder="Campaign name"
              value={campForm.name}
              onChange={(e) => setCampForm({ ...campForm, name: e.target.value })}
            />
            <select
              className="sv-input"
              value={campForm.channel}
              onChange={(e) => setCampForm({ ...campForm, channel: e.target.value })}
            >
              <option value="WHATSAPP">WHATSAPP</option>
              <option value="EMAIL">EMAIL</option>
              <option value="SMS">SMS</option>
            </select>
            <input
              className="sv-input"
              placeholder="Group (ALL / VIP / FAMILY)"
              value={campForm.targetGroup}
              onChange={(e) => setCampForm({ ...campForm, targetGroup: e.target.value })}
            />
            <textarea
              rows={2}
              required
              className="sv-input sm:col-span-3"
              placeholder="Campaign message body..."
              value={campForm.body}
              onChange={(e) => setCampForm({ ...campForm, body: e.target.value })}
            />
            <button type="submit" className="rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] sm:col-span-3">
              Save Campaign Draft
            </button>
          </form>

          <div className="divide-y divide-[var(--sv-border-subtle)] border-t border-[var(--sv-border-subtle)] text-xs">
            {campaigns.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <div className="font-semibold text-[var(--sv-ink)]">{c.name}</div>
                  <div className="text-[var(--sv-ink-muted)]">
                    {c.channel} · Group {c.targetGroup} · Status {c.status} · Sent {c.sentCount}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest<{ note: string }>(`/api/v1/events/${eventId}/campaigns/${c.id}/dispatch`, {
                      method: 'POST',
                      token,
                    });
                    if (res.ok && res.data) {
                      onNotice(res.data.note);
                      await loadOps();
                    }
                  }}
                  className="rounded border border-[#C6A64F] px-3 py-1 text-[#C6A64F]"
                >
                  Dispatch
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // TAB: AURA+ GOVERNED COMMAND CENTER
  return (
    <div className="space-y-6">
      <div className="sv-card p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
          <Bot className="h-4 w-4 text-[#C6A64F]" /> AURA+ Command Center · Proposes Only, Core Validates
        </div>
        <p className="text-xs text-[var(--sv-ink-muted)]">
          AURA+ grounds recommendations in your live event database and queues structured proposals. Nothing is written to your event until you explicitly click Approve &amp; Execute.
        </p>

        <form onSubmit={sendAuraMessage} className="flex gap-2">
          <input
            className="sv-input flex-1"
            placeholder="Ask AURA+ to propose tasks, schedule sessions, or reminder campaign drafts..."
            value={auraInput}
            onChange={(e) => setAuraInput(e.target.value)}
          />
          <button
            type="submit"
            disabled={auraBusy}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5" /> {auraBusy ? 'Thinking...' : 'Ask AURA+'}
          </button>
        </form>

        {(aura?.conversations[0]?.messages || []).length > 0 && (
          <div className="max-h-56 space-y-2 overflow-y-auto rounded-md border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] p-3 text-xs">
            {aura!.conversations[0].messages.map((m) => (
              <div key={m.id} className={m.role === 'USER' ? 'text-[#C6A64F]' : 'text-[var(--sv-ink)]'}>
                <span className="font-semibold">{m.role === 'USER' ? 'Host' : 'AURA+'}:</span> {m.content}
              </div>
            ))}
          </div>
        )}

        <form onSubmit={createManualProposal} className="grid gap-2 border-t border-[var(--sv-border-subtle)] pt-4 sm:grid-cols-4">
          <select
            className="sv-input"
            value={quickPropType}
            onChange={(e) => setQuickPropType(e.target.value as typeof quickPropType)}
          >
            <option value="ADD_TASK">Propose Task</option>
            <option value="ADD_SCHEDULE_ITEM">Propose Schedule Item</option>
            <option value="CREATE_CAMPAIGN_DRAFT">Propose Campaign Draft</option>
          </select>
          <input
            className="sv-input sm:col-span-2"
            placeholder="Queue structured proposal directly for approval testing"
            value={quickPropTitle}
            onChange={(e) => setQuickPropTitle(e.target.value)}
          />
          <button type="submit" className="rounded-md border border-[#C6A64F] px-3 py-2 text-xs font-medium text-[#C6A64F]">
            Queue Proposal
          </button>
        </form>
      </div>

      {/* Proposals Approval Queue */}
      <div className="sv-card p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[var(--sv-ink)]">
          Structured Proposals Queue ({aura?.proposals.length || 0})
        </h3>
        {!aura || aura.proposals.length === 0 ? (
          <p className="text-xs text-[var(--sv-ink-muted)]">No AURA+ proposals queued yet.</p>
        ) : (
          <div className="divide-y divide-[var(--sv-border-subtle)]">
            {aura.proposals.map((p) => (
              <div key={p.id} className="py-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[var(--sv-ink)]">{p.title}</div>
                    <div className="text-[var(--sv-ink-muted)]">
                      {p.actionType} · Risk {p.riskLevel} · Status {p.status}
                    </div>
                  </div>
                  {p.status === 'PENDING' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void approveProposal(p.id)}
                        className="inline-flex items-center gap-1 rounded bg-emerald-600/20 px-3 py-1 text-emerald-300"
                      >
                        <Check className="h-3.5 w-3.5" /> Approve &amp; Execute
                      </button>
                      <button
                        type="button"
                        onClick={() => void rejectProposal(p.id)}
                        className="inline-flex items-center gap-1 rounded bg-red-600/20 px-3 py-1 text-red-300"
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
                {p.summary && <p className="text-[var(--sv-ink-muted)]">{p.summary}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
