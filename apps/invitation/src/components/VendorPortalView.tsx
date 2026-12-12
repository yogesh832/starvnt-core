import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { apiRequest, formatMinorCurrency } from '../lib/api';

interface VendorPortalViewProps {
  token: string | null;
}

interface CatalogService {
  id: string;
  key: string;
  name: string;
  categoryKey: string;
  description: string;
  basePriceMinor: number;
  currency: string;
  workspaceKey: string;
}

interface VendorData {
  id: string;
  businessName: string;
  slug: string;
  city: string;
  bio: string;
  portfolioUrl: string;
  kycDocumentRef: string;
  profileStatus: string;
  verificationStatus: string;
  isActive: boolean;
  bookingEligible: boolean;
  rejectionReason: string;
  services: Array<{
    id: string;
    serviceId: string;
    startingPriceMinor: number;
    currency: string;
    notes: string;
    service: CatalogService;
  }>;
  enquiries: Array<{
    id: string;
    brief: string;
    budgetMinor: number | null;
    status: string;
    createdAt: string;
    event: { id: string; slug: string; titleEn: string; startUtc: string | null; venueName: string };
    service: { id: string; name: string; categoryKey: string };
    hostUser: { name: string; email: string };
  }>;
  quotations: Array<{
    id: string;
    enquiryId: string;
    currentVersion: number;
    totalMinor: number;
    currency: string;
    status: string;
    updatedAt: string;
    event: { id: string; slug: string; titleEn: string };
    enquiry: { id: string; brief: string; service: { name: string } };
    revisions: Array<{ id: string; versionNum: number; lineItemsJson: string; totalMinor: number; terms: string; createdAt: string }>;
  }>;
  bookings: Array<{
    id: string;
    status: string;
    agreedTotalMinor: number;
    currency: string;
    confirmedAt: string | null;
    event: { id: string; slug: string; titleEn: string; venueName: string };
    service: { id: string; name: string; categoryKey: string; workspaceKey: string };
    orders: Array<{ id: string; orderNumber: string; amountMinor: number; status: string }>;
    entitlements: Array<{ id: string; workspaceKey: string; status: string }>;
  }>;
  payouts: Array<{ id: string; amountMinor: number; currency: string; status: string; reference: string; paidAt: string | null }>;
  ledgerEntries: Array<{ id: string; entryType: string; amountMinor: number; currency: string; reference: string; notes: string; createdAt: string }>;
}

export function VendorPortalView({ token }: VendorPortalViewProps) {
  const [tab, setTab] = useState<'profile' | 'services' | 'enquiries' | 'quotations' | 'bookings'>('profile');
  const [vendor, setVendor] = useState<VendorData | null>(null);
  const [openPool, setOpenPool] = useState<VendorData['enquiries']>([]);
  const [catalog, setCatalog] = useState<CatalogService[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ msg: string; isError?: boolean } | null>(null);

  // Profile form
  const [profileForm, setProfileForm] = useState({
    businessName: '',
    city: '',
    bio: '',
    portfolioUrl: '',
    kycDocumentRef: '',
  });

  // Service link form
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [startingPriceMajor, setStartingPriceMajor] = useState('');
  const [serviceNotes, setServiceNotes] = useState('');

  // Quotation form
  const [quoteEnquiryId, setQuoteEnquiryId] = useState('');
  const [quoteLineLabel, setQuoteLineLabel] = useState('');
  const [quoteAmountMajor, setQuoteAmountMajor] = useState('');
  const [quoteTerms, setQuoteTerms] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, svcRes] = await Promise.all([
        apiRequest<{ vendor: VendorData; openPoolEnquiries: VendorData['enquiries'] }>('/api/v1/vendor/me', { token }),
        apiRequest<{ services: CatalogService[] }>('/api/v1/services', { token }),
      ]);
      if (meRes.ok && meRes.data) {
        const v = meRes.data.vendor;
        setVendor(v);
        setOpenPool(meRes.data.openPoolEnquiries || []);
        setProfileForm({
          businessName: v.businessName,
          city: v.city,
          bio: v.bio,
          portfolioUrl: v.portfolioUrl,
          kycDocumentRef: v.kycDocumentRef,
        });
      } else if (meRes.error) {
        setNotice({ msg: meRes.error.message, isError: true });
      }
      if (svcRes.ok && svcRes.data) {
        setCatalog(svcRes.data.services);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    const res = await apiRequest('/api/v1/vendor/profile', {
      method: 'PATCH',
      token,
      body: profileForm,
    });
    if (!res.ok) {
      setNotice({ msg: res.error?.message || 'Failed to save profile.', isError: true });
      return;
    }
    setNotice({ msg: 'Vendor profile updated.' });
    await loadData();
  }

  async function submitVerification() {
    const res = await apiRequest('/api/v1/vendor/submit-verification', { method: 'POST', token });
    if (!res.ok) {
      setNotice({ msg: res.error?.message || 'Unable to submit for verification.', isError: true });
      return;
    }
    setNotice({ msg: 'KYC & business profile submitted to StarVnt Super Admin for verification.' });
    await loadData();
  }

  async function linkService(e: FormEvent) {
    e.preventDefault();
    if (!selectedServiceId) return;
    const minor = Math.round((Number(startingPriceMajor) || 0) * 100);
    const res = await apiRequest('/api/v1/vendor/services', {
      method: 'POST',
      token,
      body: { serviceId: selectedServiceId, startingPriceMinor: minor, currency: 'INR', notes: serviceNotes.trim() },
    });
    if (!res.ok) {
      setNotice({ msg: res.error?.message || 'Unable to attach service.', isError: true });
      return;
    }
    setStartingPriceMajor('');
    setServiceNotes('');
    setNotice({ msg: 'Service added to your vendor offerings.' });
    await loadData();
  }

  async function submitQuotation(e: FormEvent) {
    e.preventDefault();
    if (!quoteEnquiryId || !quoteLineLabel.trim()) return;
    const minor = Math.round((Number(quoteAmountMajor) || 0) * 100);
    const res = await apiRequest('/api/v1/vendor/quotations', {
      method: 'POST',
      token,
      body: {
        enquiryId: quoteEnquiryId,
        lineItems: [{ label: quoteLineLabel.trim(), amountMinor: minor }],
        currency: 'INR',
        terms: quoteTerms.trim(),
      },
    });
    if (!res.ok) {
      setNotice({ msg: res.error?.message || 'Unable to send quotation.', isError: true });
      return;
    }
    setQuoteEnquiryId('');
    setQuoteLineLabel('');
    setQuoteAmountMajor('');
    setQuoteTerms('');
    setNotice({ msg: 'Quotation v1 sent to event host.' });
    await loadData();
  }

  if (loading && !vendor) {
    return <div className="p-12 text-center text-xs text-[var(--sv-ink-muted)]">Loading Vendor OS Portal...</div>;
  }

  if (!vendor) {
    return (
      <div className="mx-auto max-w-2xl p-10 text-center text-sm text-[var(--sv-ink-muted)]">
        No vendor profile linked to this account. Register as a Vendor Partner to access Vendor OS.
      </div>
    );
  }

  const allEnquiries = [...vendor.enquiries, ...openPool];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--sv-border-subtle)] pb-5">
        <div>
          <div className="text-xs text-[var(--sv-ink-muted)]">
            Vendor OS · Profile {vendor.profileStatus} · KYC {vendor.verificationStatus} ·{' '}
            {vendor.bookingEligible ? 'Booking Eligible' : 'Verification Pending'}
          </div>
          <h1 className="font-editorial mt-1 text-3xl font-semibold text-[var(--sv-ink)]">{vendor.businessName}</h1>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--sv-border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--sv-ink)] hover:border-[#C6A64F]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {notice && (
        <div
          className={`mb-5 rounded-md border px-4 py-2.5 text-xs ${
            notice.isError
              ? 'border-red-500/40 bg-red-500/10 text-red-300'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          {notice.msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[248px_1fr]">
        {/* Sidebar Navigation */}
        <aside className="space-y-1">
          {[
            { id: 'profile', label: 'Profile & KYC', icon: ShieldCheck },
            { id: 'services', label: `My Services (${vendor.services.length})`, icon: Briefcase },
            { id: 'enquiries', label: `Enquiries (${allEnquiries.length})`, icon: ClipboardList },
            { id: 'quotations', label: `Quotations (${vendor.quotations.length})`, icon: FileSpreadsheet },
            { id: 'bookings', label: `Bookings & Ledger (${vendor.bookings.length})`, icon: Wallet },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex w-full items-center gap-2.5 rounded-md px-3.5 py-2.5 text-left text-xs font-medium transition whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-[#C6A64F]/15 text-[#C6A64F]'
                    : 'text-[var(--sv-ink-muted)] hover:bg-[var(--sv-surface)] hover:text-[var(--sv-ink)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" /> {item.label}
              </button>
            );
          })}
        </aside>

        {/* Main Workspace */}
        <section className="min-w-0 space-y-6">
          {tab === 'profile' && (
            <div className="sv-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sv-border-subtle)] pb-4">
                <div>
                  <h2 className="text-base font-semibold text-[var(--sv-ink)]">Business Profile &amp; KYC Verification</h2>
                  <p className="mt-0.5 text-xs text-[var(--sv-ink-muted)]">
                    Profile completion, verification, activation, and booking eligibility are tracked independently.
                  </p>
                </div>
                {vendor.verificationStatus !== 'VERIFIED' && (
                  <button
                    type="button"
                    onClick={() => void submitVerification()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Submit for Super Admin Review
                  </button>
                )}
              </div>

              {vendor.rejectionReason && (
                <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  Rejection feedback: {vendor.rejectionReason}
                </div>
              )}

              <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="sv-label">Business Name</label>
                  <input
                    className="sv-input"
                    required
                    value={profileForm.businessName}
                    onChange={(e) => setProfileForm({ ...profileForm, businessName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="sv-label">Primary City *</label>
                  <input
                    className="sv-input"
                    required
                    value={profileForm.city}
                    onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                    placeholder="e.g. Kolkata, Mumbai, Bengaluru"
                  />
                </div>
                <div>
                  <label className="sv-label">KYC / GST / Business Reg Reference *</label>
                  <input
                    className="sv-input font-mono tabular-nums"
                    required
                    value={profileForm.kycDocumentRef}
                    onChange={(e) => setProfileForm({ ...profileForm, kycDocumentRef: e.target.value })}
                    placeholder="GSTIN / PAN / Trade License Reference"
                  />
                </div>
                <div>
                  <label className="sv-label">Portfolio URL (Optional)</label>
                  <input
                    className="sv-input"
                    value={profileForm.portfolioUrl}
                    onChange={(e) => setProfileForm({ ...profileForm, portfolioUrl: e.target.value })}
                    placeholder="https://yourstudio.example.com"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="sv-label">About Your Craft &amp; Experience (Min 10 Chars) *</label>
                  <textarea
                    rows={3}
                    className="sv-input"
                    required
                    minLength={10}
                    value={profileForm.bio}
                    onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                    placeholder="Describe your event specialties, team size, and deliverables."
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="rounded-md bg-[#C6A64F] px-5 py-2 text-xs font-semibold text-[#0A0A0F]"
                  >
                    Save Profile &amp; KYC Details
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === 'services' && (
            <div className="sv-card p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-[var(--sv-ink)]">Attach Platform Service Offerings</h2>
                <p className="mt-0.5 text-xs text-[var(--sv-ink-muted)]">
                  Link your business to active services curated in the StarVnt catalog so hosts can send enquiries.
                </p>
              </div>
              {catalog.length === 0 ? (
                <div className="rounded-md border border-[var(--sv-border-subtle)] p-6 text-center text-xs text-[var(--sv-ink-muted)]">
                  No catalog services have been published by Super Admin yet. Once services are added in Admin OS, they appear here.
                </div>
              ) : (
                <form onSubmit={linkService} className="grid gap-3 sm:grid-cols-4">
                  <select
                    className="sv-input sm:col-span-2"
                    required
                    value={selectedServiceId}
                    onChange={(e) => setSelectedServiceId(e.target.value)}
                  >
                    <option value="">Select a catalog service...</option>
                    {catalog.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.categoryKey})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    className="sv-input font-mono tabular-nums"
                    placeholder="Starting price (INR)"
                    value={startingPriceMajor}
                    onChange={(e) => setStartingPriceMajor(e.target.value)}
                    required
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Service
                  </button>
                  <input
                    className="sv-input sm:col-span-4"
                    placeholder="Deliverables or package notes (optional)"
                    value={serviceNotes}
                    onChange={(e) => setServiceNotes(e.target.value)}
                  />
                </form>
              )}

              <div className="divide-y divide-[var(--sv-border-subtle)] border-t border-[var(--sv-border-subtle)]">
                {vendor.services.length === 0 ? (
                  <div className="py-6 text-xs text-[var(--sv-ink-muted)]">No services attached yet.</div>
                ) : (
                  vendor.services.map((vs) => (
                    <div key={vs.id} className="flex items-center justify-between py-3 text-xs">
                      <div>
                        <div className="font-semibold text-[var(--sv-ink)]">{vs.service.name}</div>
                        <div className="text-[var(--sv-ink-muted)]">
                          {vs.service.categoryKey} · Workspace {vs.service.workspaceKey}
                          {vs.notes ? ` · ${vs.notes}` : ''}
                        </div>
                      </div>
                      <div className="font-mono tabular-nums font-semibold text-[#C6A64F]">
                        From {formatMinorCurrency(vs.startingPriceMinor, vs.currency)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'enquiries' && (
            <div className="space-y-5">
              <div className="sv-card p-6">
                <h2 className="text-base font-semibold text-[var(--sv-ink)]">Incoming Host Enquiries</h2>
                <p className="mt-0.5 text-xs text-[var(--sv-ink-muted)]">
                  Select an enquiry below to draft and submit a versioned quotation.
                </p>

                {allEnquiries.length === 0 ? (
                  <div className="mt-4 rounded-md border border-[var(--sv-border-subtle)] p-6 text-center text-xs text-[var(--sv-ink-muted)]">
                    No active enquiries yet. Ensure your profile is verified and linked to catalog services.
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-[var(--sv-border-subtle)] border-t border-[var(--sv-border-subtle)]">
                    {allEnquiries.map((enq) => (
                      <div key={enq.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs">
                        <div>
                          <div className="font-semibold text-[var(--sv-ink)]">
                            {enq.event.titleEn || enq.event.slug} · {enq.service.name}
                          </div>
                          <div className="mt-0.5 text-[var(--sv-ink-muted)]">
                            Host {enq.hostUser.name} · Status {enq.status}
                            {enq.budgetMinor ? ` · Budget ${formatMinorCurrency(enq.budgetMinor)}` : ''}
                          </div>
                          <p className="mt-1 text-[var(--sv-ink)]">{enq.brief}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setQuoteEnquiryId(enq.id)}
                          className="rounded-md border border-[#C6A64F] px-3 py-1.5 text-xs font-medium text-[#C6A64F] hover:bg-[#C6A64F]/10"
                        >
                          Prepare Quote
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {quoteEnquiryId && (
                <form onSubmit={submitQuotation} className="sv-card p-6 space-y-4">
                  <div className="text-sm font-semibold text-[var(--sv-ink)]">
                    Issue Formal Quotation · Enquiry {quoteEnquiryId.slice(-6)}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      className="sv-input sm:col-span-2"
                      required
                      placeholder="Primary deliverable line item (e.g. Full-Day Photography + Film)"
                      value={quoteLineLabel}
                      onChange={(e) => setQuoteLineLabel(e.target.value)}
                    />
                    <input
                      type="number"
                      min={0}
                      required
                      className="sv-input font-mono tabular-nums"
                      placeholder="Amount (INR)"
                      value={quoteAmountMajor}
                      onChange={(e) => setQuoteAmountMajor(e.target.value)}
                    />
                    <textarea
                      rows={2}
                      className="sv-input sm:col-span-3"
                      placeholder="Payment schedule, delivery timeline, and terms"
                      value={quoteTerms}
                      onChange={(e) => setQuoteTerms(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F]">
                      Send Quotation v1
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuoteEnquiryId('')}
                      className="rounded-md border border-[var(--sv-border-subtle)] px-4 py-2 text-xs text-[var(--sv-ink-muted)]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {tab === 'quotations' && (
            <div className="sv-card p-6">
              <h2 className="text-base font-semibold text-[var(--sv-ink)]">Versioned Quotations</h2>
              {vendor.quotations.length === 0 ? (
                <div className="mt-4 py-6 text-center text-xs text-[var(--sv-ink-muted)]">No quotations sent yet.</div>
              ) : (
                <div className="mt-4 divide-y divide-[var(--sv-border-subtle)] border-t border-[var(--sv-border-subtle)]">
                  {vendor.quotations.map((q) => (
                    <div key={q.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs">
                      <div>
                        <div className="font-semibold text-[var(--sv-ink)]">
                          {q.event.titleEn || q.event.slug} · {q.enquiry.service.name}
                        </div>
                        <div className="text-[var(--sv-ink-muted)]">
                          Revision v{q.currentVersion} · Status {q.status} · {new Date(q.updatedAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="font-mono tabular-nums font-semibold text-[#C6A64F]">
                        {formatMinorCurrency(q.totalMinor, q.currency)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'bookings' && (
            <div className="space-y-6">
              <div className="sv-card p-6">
                <h2 className="text-base font-semibold text-[var(--sv-ink)]">Confirmed Bookings &amp; Unlocked Workspaces</h2>
                {vendor.bookings.length === 0 ? (
                  <div className="mt-4 py-6 text-center text-xs text-[var(--sv-ink-muted)]">No bookings confirmed yet.</div>
                ) : (
                  <div className="mt-4 divide-y divide-[var(--sv-border-subtle)] border-t border-[var(--sv-border-subtle)]">
                    {vendor.bookings.map((b) => (
                      <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs">
                        <div>
                          <div className="font-semibold text-[var(--sv-ink)]">
                            {b.event.titleEn || b.event.slug} · {b.service.name}
                          </div>
                          <div className="text-[var(--sv-ink-muted)]">
                            Booking {b.status} · Workspace {b.service.workspaceKey} · Orders{' '}
                            {b.orders.map((o) => `${o.orderNumber} (${o.status})`).join(', ') || 'None'}
                          </div>
                        </div>
                        <div className="font-mono tabular-nums font-semibold text-[var(--sv-ink)]">
                          {formatMinorCurrency(b.agreedTotalMinor, b.currency)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="sv-card p-6">
                <h2 className="text-base font-semibold text-[var(--sv-ink)]">Verified Payouts &amp; Immutable Ledger</h2>
                {vendor.ledgerEntries.length === 0 ? (
                  <div className="mt-4 py-6 text-center text-xs text-[var(--sv-ink-muted)]">No ledger entries recorded yet.</div>
                ) : (
                  <table className="mt-3 w-full text-left text-xs">
                    <thead className="border-b border-[var(--sv-border-subtle)] text-[var(--sv-ink-muted)]">
                      <tr>
                        <th className="py-2">Type</th>
                        <th className="py-2">Reference</th>
                        <th className="py-2">Notes</th>
                        <th className="py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--sv-border-subtle)]">
                      {vendor.ledgerEntries.map((le) => (
                        <tr key={le.id}>
                          <td className="py-2 font-medium text-[var(--sv-ink)]">{le.entryType}</td>
                          <td className="py-2 font-mono tabular-nums text-[var(--sv-ink-muted)]">{le.reference || '—'}</td>
                          <td className="py-2 text-[var(--sv-ink-muted)]">{le.notes}</td>
                          <td className="py-2 text-right font-mono tabular-nums font-semibold text-[#C6A64F]">
                            {formatMinorCurrency(le.amountMinor, le.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
