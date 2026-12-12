import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, FileText, KeyRound, Plus, Settings, ShieldCheck, Store, Wallet, X } from 'lucide-react';
import { apiRequest, formatMinorCurrency } from '../lib/api';

interface AdminEnterprisePanelsProps {
  token: string | null;
  section: 'services' | 'vendors' | 'finance' | 'governance';
  onFeedback: (msg: string) => void;
}

interface AdminServiceRow {
  id: string;
  key: string;
  name: string;
  categoryKey: string;
  description: string;
  basePriceMinor: number;
  currency: string;
  workspaceKey: string;
  _count: { vendorServices: number; enquiries: number; bookings: number };
}

interface AdminVendorRow {
  id: string;
  businessName: string;
  city: string;
  kycDocumentRef: string;
  profileStatus: string;
  verificationStatus: string;
  isActive: boolean;
  bookingEligible: boolean;
  user: { name: string; email: string };
  _count: { enquiries: number; quotations: number; bookings: number };
}

interface FinancePayload {
  summary: {
    verifiedPaymentsMinor: number;
    processedRefundsMinor: number;
    netCollectedMinor: number;
    paidPayoutsMinor: number;
    pendingOrdersCount: number;
  };
  orders: Array<{
    id: string;
    orderNumber: string;
    amountMinor: number;
    currency: string;
    status: string;
    event: { slug: string; titleEn: string };
    booking: { id: string; vendor: { businessName: string }; service: { name: string } };
    payments: Array<{ id: string; amountMinor: number; providerRef: string; status: string }>;
  }>;
  ledger: Array<{
    id: string;
    entryType: string;
    amountMinor: number;
    currency: string;
    reference: string;
    notes: string;
    createdAt: string;
  }>;
}

interface GovernancePayload {
  roles: Array<{ id: string; key: string; label: string; isSystem: boolean; permissions: string[] }>;
  organizations: Array<{ id: string; name: string; type: string; owner: { email: string }; _count: { memberships: number; events: number } }>;
  cmsPages: Array<{ id: string; slug: string; title: string; status: string; updatedAt: string }>;
  prompts: Array<{ id: string; key: string; version: number; model: string; isActive: boolean; systemPrompt: string }>;
  settings: {
    environment: string;
    geminiConfigured: boolean;
    activeModel: string;
    governance: { activeEntitlementRules: number; totalRoles: number; totalCmsPages: number; bookingAccessPolicy: string };
  } | null;
}

export function AdminEnterprisePanels({ token, section, onFeedback }: AdminEnterprisePanelsProps) {
  const [services, setServices] = useState<AdminServiceRow[]>([]);
  const [vendors, setVendors] = useState<AdminVendorRow[]>([]);
  const [finance, setFinance] = useState<FinancePayload | null>(null);
  const [gov, setGov] = useState<GovernancePayload>({ roles: [], organizations: [], cmsPages: [], prompts: [], settings: null });

  // Service form
  const [svcForm, setSvcForm] = useState({ key: '', name: '', categoryKey: 'photography', basePriceMajor: '', description: '' });

  // Offline Payment Verification form
  const [verifyOrderId, setVerifyOrderId] = useState<string | null>(null);
  const [payAmountMajor, setPayAmountMajor] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');

  // CMS & Prompt forms
  const [cmsForm, setCmsForm] = useState({ slug: '', title: '', body: '', status: 'PUBLISHED' });
  const [promptForm, setPromptForm] = useState({ key: 'aura_command_center', systemPrompt: '', model: 'gemini-4-hydrogen' });

  const loadSection = useCallback(async () => {
    if (section === 'services') {
      const res = await apiRequest<{ services: AdminServiceRow[] }>('/api/admin/services', { token });
      if (res.ok && res.data) setServices(res.data.services);
    } else if (section === 'vendors') {
      const res = await apiRequest<{ vendors: AdminVendorRow[] }>('/api/admin/vendors', { token });
      if (res.ok && res.data) setVendors(res.data.vendors);
    } else if (section === 'finance') {
      const res = await apiRequest<FinancePayload>('/api/admin/finance', { token });
      if (res.ok && res.data) setFinance(res.data);
    } else if (section === 'governance') {
      const [rbacRes, cmsRes, promptRes, setRes] = await Promise.all([
        apiRequest<{ roles: GovernancePayload['roles']; organizations: GovernancePayload['organizations'] }>('/api/admin/rbac', { token }),
        apiRequest<{ pages: GovernancePayload['cmsPages'] }>('/api/admin/cms', { token }),
        apiRequest<{ prompts: GovernancePayload['prompts'] }>('/api/admin/aura/prompts', { token }),
        apiRequest<GovernancePayload['settings']>('/api/admin/settings', { token }),
      ]);
      setGov({
        roles: rbacRes.ok && rbacRes.data ? rbacRes.data.roles : [],
        organizations: rbacRes.ok && rbacRes.data ? rbacRes.data.organizations : [],
        cmsPages: cmsRes.ok && cmsRes.data ? cmsRes.data.pages : [],
        prompts: promptRes.ok && promptRes.data ? promptRes.data.prompts : [],
        settings: setRes.ok && setRes.data ? setRes.data : null,
      });
    }
  }, [section, token]);

  useEffect(() => {
    void loadSection();
  }, [loadSection]);

  async function createService(e: FormEvent) {
    e.preventDefault();
    const res = await apiRequest('/api/admin/services', {
      method: 'POST',
      token,
      body: {
        key: svcForm.key.trim().toLowerCase(),
        name: svcForm.name.trim(),
        categoryKey: svcForm.categoryKey,
        basePriceMinor: Math.round((Number(svcForm.basePriceMajor) || 0) * 100),
        description: svcForm.description.trim(),
      },
    });
    if (!res.ok) return onFeedback(res.error?.message || 'Failed to save service.');
    setSvcForm({ key: '', name: '', categoryKey: 'photography', basePriceMajor: '', description: '' });
    onFeedback('Catalog service published.');
    await loadSection();
  }

  async function verifyOfflinePayment(e: FormEvent) {
    e.preventDefault();
    if (!verifyOrderId) return;
    const res = await apiRequest(`/api/admin/finance/orders/${verifyOrderId}/verify-offline-payment`, {
      method: 'POST',
      token,
      body: {
        amountMinor: Math.round((Number(payAmountMajor) || 0) * 100),
        providerRef: payRef.trim(),
        proofNote: payNote.trim(),
      },
    });
    if (!res.ok) return onFeedback(res.error?.message || 'Payment verification failed.');
    setVerifyOrderId(null);
    setPayAmountMajor('');
    setPayRef('');
    setPayNote('');
    onFeedback('Offline bank payment verified and posted to immutable ledger.');
    await loadSection();
  }

  if (section === 'services') {
    return (
      <div className="space-y-6">
        <form onSubmit={createService} className="sv-card grid gap-3 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2 flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
            <Store className="h-4 w-4 text-[#C6A64F]" /> Publish Official Platform Service Catalog Entry
          </div>
          <input
            className="sv-input font-mono tabular-nums"
            required
            placeholder="service-slug (e.g. wedding-photography)"
            value={svcForm.key}
            onChange={(e) => setSvcForm({ ...svcForm, key: e.target.value })}
          />
          <input
            className="sv-input"
            required
            placeholder="Service Name (e.g. Cinematic Event Photography)"
            value={svcForm.name}
            onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })}
          />
          <select
            className="sv-input"
            value={svcForm.categoryKey}
            onChange={(e) => setSvcForm({ ...svcForm, categoryKey: e.target.value })}
          >
            <option value="photography">photography (unlocks workspace:vendor_photography)</option>
            <option value="catering">catering (unlocks workspace:vendor_catering)</option>
            <option value="decor">decor (unlocks workspace:vendor_decor)</option>
            <option value="entertainment">entertainment (unlocks workspace:vendor_entertainment)</option>
            <option value="venue">venue (unlocks workspace:vendor_venue)</option>
            <option value="production">production (unlocks workspace:vendor_production)</option>
          </select>
          <input
            type="number"
            min={0}
            className="sv-input font-mono tabular-nums"
            placeholder="Reference base price (INR)"
            value={svcForm.basePriceMajor}
            onChange={(e) => setSvcForm({ ...svcForm, basePriceMajor: e.target.value })}
          />
          <input
            className="sv-input sm:col-span-2"
            placeholder="Service description"
            value={svcForm.description}
            onChange={(e) => setSvcForm({ ...svcForm, description: e.target.value })}
          />
          <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] sm:col-span-2">
            <Plus className="h-3.5 w-3.5" /> Save Catalog Service
          </button>
        </form>

        <div className="sv-card divide-y divide-[var(--sv-border-subtle)] p-5 text-xs">
          {services.length === 0 ? (
            <div className="py-6 text-center text-[var(--sv-ink-muted)]">No services created yet.</div>
          ) : (
            services.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <div className="font-semibold text-[var(--sv-ink)]">{s.name}</div>
                  <div className="text-[var(--sv-ink-muted)]">
                    {s.key} · {s.categoryKey} · Workspace {s.workspaceKey} · {s._count.vendorServices} Vendors · {s._count.bookings} Bookings
                  </div>
                </div>
                <div className="font-mono tabular-nums font-semibold text-[#C6A64F]">
                  {formatMinorCurrency(s.basePriceMinor, s.currency)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (section === 'vendors') {
    return (
      <div className="sv-card p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
          <ShieldCheck className="h-4 w-4 text-[#C6A64F]" /> Real Vendor KYC &amp; Booking Eligibility Queue ({vendors.length})
        </div>
        {vendors.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--sv-ink-muted)]">
            Zero vendor partners registered yet. Vendors self-register via Auth → Register as Vendor Partner.
          </div>
        ) : (
          <div className="divide-y divide-[var(--sv-border-subtle)] text-xs">
            {vendors.map((v) => (
              <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div>
                  <div className="font-semibold text-[var(--sv-ink)]">{v.businessName}</div>
                  <div className="text-[var(--sv-ink-muted)]">
                    {v.user.name} ({v.user.email}) · {v.city || 'City pending'} · KYC Ref {v.kycDocumentRef || 'Pending'}
                  </div>
                  <div className="font-mono tabular-nums mt-0.5 text-[11px] text-[#C6A64F]">
                    Profile {v.profileStatus} · KYC {v.verificationStatus} · Active {v.isActive ? 'YES' : 'NO'} · Bookable {v.bookingEligible ? 'YES' : 'NO'}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest(`/api/admin/vendors/${v.id}/verify`, {
                        method: 'PATCH',
                        token,
                        body: { verificationStatus: 'VERIFIED', isActive: true, bookingEligible: true },
                      });
                      if (res.ok) {
                        onFeedback(`${v.businessName} verified and enabled for bookings.`);
                        await loadSection();
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded bg-emerald-600/20 px-3 py-1.5 text-emerald-300"
                  >
                    <Check className="h-3.5 w-3.5" /> Verify &amp; Enable
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest(`/api/admin/vendors/${v.id}/verify`, {
                        method: 'PATCH',
                        token,
                        body: { verificationStatus: 'REJECTED', isActive: false, bookingEligible: false, rejectionReason: 'KYC verification requires updated documentation.' },
                      });
                      if (res.ok) {
                        onFeedback(`${v.businessName} rejected.`);
                        await loadSection();
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded bg-red-600/20 px-3 py-1.5 text-red-300"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (section === 'finance') {
    return (
      <div className="space-y-6">
        {finance && (
          <div className="grid gap-4 sm:grid-cols-4">
            {[
              { label: 'Verified Payments', value: formatMinorCurrency(finance.summary.verifiedPaymentsMinor) },
              { label: 'Processed Refunds', value: formatMinorCurrency(finance.summary.processedRefundsMinor) },
              { label: 'Net Collected', value: formatMinorCurrency(finance.summary.netCollectedMinor) },
              { label: 'Pending Orders', value: String(finance.summary.pendingOrdersCount) },
            ].map((stat) => (
              <div key={stat.label} className="sv-card p-4">
                <div className="text-[11px] text-[var(--sv-ink-muted)]">{stat.label}</div>
                <div className="font-mono tabular-nums mt-1 text-2xl font-semibold text-[var(--sv-ink)]">{stat.value}</div>
              </div>
            ))}
          </div>
        )}

        <div className="sv-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
            <Wallet className="h-4 w-4 text-[#C6A64F]" /> Orders &amp; Offline / Bank Verification Queue
          </div>
          {!finance || finance.orders.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--sv-ink-muted)]">No commercial orders created yet.</div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)] text-xs">
              {finance.orders.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div className="font-mono tabular-nums font-semibold text-[var(--sv-ink)]">
                      {o.orderNumber} · {formatMinorCurrency(o.amountMinor, o.currency)} · {o.status}
                    </div>
                    <div className="text-[var(--sv-ink-muted)]">
                      Event /e/{o.event.slug} · {o.booking.service.name} · {o.booking.vendor.businessName}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {['PENDING_PAYMENT', 'PARTIALLY_PAID'].includes(o.status) && (
                      <button
                        type="button"
                        onClick={() => {
                          setVerifyOrderId(o.id);
                          setPayAmountMajor(String(o.amountMinor / 100));
                        }}
                        className="rounded bg-[#C6A64F] px-3 py-1.5 font-semibold text-[#0A0A0F]"
                      >
                        Verify Offline Payment
                      </button>
                    )}
                    {o.payments.filter((p) => p.status === 'VERIFIED').map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={async () => {
                          const res = await apiRequest(`/api/admin/finance/payments/${p.id}/refund`, {
                            method: 'POST',
                            token,
                            body: { amountMinor: p.amountMinor, reason: 'Admin audited refund', revokeEntitlement: true },
                          });
                          if (res.ok) {
                            onFeedback('Refund processed, posted to ledger, and booking entitlement revoked.');
                            await loadSection();
                          } else {
                            onFeedback(res.error?.message || 'Refund failed.');
                          }
                        }}
                        className="rounded bg-red-600/20 px-3 py-1.5 text-red-300"
                      >
                        Refund {formatMinorCurrency(p.amountMinor, o.currency)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {verifyOrderId && (
            <form onSubmit={verifyOfflinePayment} className="grid gap-3 border-t border-[var(--sv-border-subtle)] pt-4 sm:grid-cols-3">
              <input
                type="number"
                required
                className="sv-input font-mono tabular-nums"
                placeholder="Verified Amount (INR)"
                value={payAmountMajor}
                onChange={(e) => setPayAmountMajor(e.target.value)}
              />
              <input
                className="sv-input font-mono tabular-nums"
                required
                placeholder="UTR / Bank Reference Number"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
              <input
                className="sv-input"
                required
                placeholder="Verification proof note"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
              />
              <div className="flex gap-2 sm:col-span-3">
                <button type="submit" className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white">
                  Confirm Verified Payment &amp; Post Ledger
                </button>
                <button type="button" onClick={() => setVerifyOrderId(null)} className="rounded border border-[var(--sv-border-subtle)] px-4 py-2 text-xs">
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Immutable Ledger */}
        <div className="sv-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-[var(--sv-ink)]">Immutable Double-Entry Ledger</h3>
          {!finance || finance.ledger.length === 0 ? (
            <div className="py-4 text-xs text-[var(--sv-ink-muted)]">No verified financial ledger entries yet.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sv-border-subtle)] text-[var(--sv-ink-muted)]">
                <tr>
                  <th className="py-2">Entry Type</th>
                  <th className="py-2">Reference</th>
                  <th className="py-2">Notes</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sv-border-subtle)]">
                {finance.ledger.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 font-medium text-[var(--sv-ink)]">{l.entryType}</td>
                    <td className="py-2 font-mono tabular-nums text-[var(--sv-ink-muted)]">{l.reference}</td>
                    <td className="py-2 text-[var(--sv-ink-muted)]">{l.notes}</td>
                    <td className="py-2 text-right font-mono tabular-nums font-semibold text-[#C6A64F]">
                      {formatMinorCurrency(l.amountMinor, l.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  // GOVERNANCE: RBAC, CMS, AURA+ PROMPTS & GLOBAL SETTINGS
  return (
    <div className="space-y-6">
      {gov.settings && (
        <div className="sv-card p-5 text-xs space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
            <Settings className="h-4 w-4 text-[#C6A64F]" /> Global Runtime &amp; Entitlement Governance
          </div>
          <div className="text-[var(--sv-ink-muted)]">
            Environment {gov.settings.environment} · Active AI Model {gov.settings.activeModel} · Gemini Key{' '}
            {gov.settings.geminiConfigured ? 'Configured' : 'Missing'} · Entitlement Rules {gov.settings.governance.activeEntitlementRules}
          </div>
          <div className="text-[var(--sv-ink)]">{gov.settings.governance.bookingAccessPolicy}</div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="sv-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
            <KeyRound className="h-4 w-4 text-[#C6A64F]" /> RBAC Roles ({gov.roles.length}) &amp; Organizations ({gov.organizations.length})
          </div>
          <div className="divide-y divide-[var(--sv-border-subtle)] text-xs">
            {gov.roles.map((r) => (
              <div key={r.id} className="py-2.5">
                <div className="font-semibold text-[var(--sv-ink)]">
                  {r.label} <span className="font-mono text-[#C6A64F]">({r.key})</span>
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--sv-ink-muted)]">{r.permissions.join(' · ')}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="sv-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
            <FileText className="h-4 w-4 text-[#C6A64F]" /> CMS Pages &amp; AURA+ Prompt Registry
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await apiRequest('/api/admin/cms', { method: 'POST', token, body: cmsForm });
              if (res.ok) {
                setCmsForm({ slug: '', title: '', body: '', status: 'PUBLISHED' });
                onFeedback('CMS page saved.');
                await loadSection();
              }
            }}
            className="grid gap-2 text-xs"
          >
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                className="sv-input font-mono"
                required
                placeholder="cms-slug (e.g. privacy-policy)"
                value={cmsForm.slug}
                onChange={(e) => setCmsForm({ ...cmsForm, slug: e.target.value })}
              />
              <input
                className="sv-input"
                required
                placeholder="Page Title"
                value={cmsForm.title}
                onChange={(e) => setCmsForm({ ...cmsForm, title: e.target.value })}
              />
            </div>
            <textarea
              rows={2}
              className="sv-input"
              placeholder="CMS content body"
              value={cmsForm.body}
              onChange={(e) => setCmsForm({ ...cmsForm, body: e.target.value })}
            />
            <button type="submit" className="rounded-md bg-[#C6A64F] px-3 py-1.5 font-semibold text-[#0A0A0F]">
              Save CMS Page
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await apiRequest('/api/admin/aura/prompts', { method: 'POST', token, body: promptForm });
              if (res.ok) {
                setPromptForm({ ...promptForm, systemPrompt: '' });
                onFeedback('New governed AURA+ prompt version activated.');
                await loadSection();
              }
            }}
            className="grid gap-2 border-t border-[var(--sv-border-subtle)] pt-3 text-xs"
          >
            <div className="font-medium text-[var(--sv-ink)]">Publish AURA+ Prompt Version</div>
            <input
              className="sv-input font-mono"
              value={promptForm.key}
              onChange={(e) => setPromptForm({ ...promptForm, key: e.target.value })}
            />
            <textarea
              rows={2}
              required
              minLength={10}
              className="sv-input"
              placeholder="System instructions for governed AURA+ behavior..."
              value={promptForm.systemPrompt}
              onChange={(e) => setPromptForm({ ...promptForm, systemPrompt: e.target.value })}
            />
            <button type="submit" className="rounded-md border border-[#C6A64F] px-3 py-1.5 font-medium text-[#C6A64F]">
              Activate Prompt Version
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
