import { appPath } from '../../lib/appPath';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Download,
  Gift,
  MapPin,
  Phone,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Ticket,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { OFFICIAL_STARVNT_OFFICE } from '../../data/welcomeRewardsData';
import { trackCouponClaimVerified, trackRewardRedeemed } from '../../analytics/analytics';

interface AdminRewardsPanelProps {
  token: string | null;
  onFeedback: (message: string) => void;
}

interface AdminOfferRow {
  id: string;
  offerKey: string;
  badgeText: string;
  title: string;
  discountSummary: string;
  couponInventory: number | null;
  claimedCount: number;
  isActive: boolean;
  eligibilityNotes: string;
}

interface AdminCampaign {
  id: string;
  campaignKey: string;
  campaignName: string;
  campaignStatus: 'PENDING_APPROVAL' | 'ACTIVE' | 'PAUSED' | 'ENDED';
  adminApproved: boolean;
  approvedAt: string | null;
  campaignStartAt: string | null;
  campaignEndAt: string | null;
  totalCouponInventory: number | null;
  guaranteedGiftApproved: boolean;
  officeVisitRequired: boolean;
  digitalScratchAuthorized: boolean;
  officeName: string;
  officeAddress: string;
  officeLandmark: string;
  contactPhone: string;
  eligibilityRules: string[];
  termsVersion: string;
  offers: AdminOfferRow[];
}

interface AdminClaimRow {
  id: string;
  claimReference: string;
  status: string;
  assignedRewardTitle: string | null;
  assignedRewardNotes: string | null;
  officeVerifiedAt: string | null;
  redeemedAt: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string; phoneE164: string | null };
  offer: { id: string; offerKey: string; title: string; badgeText: string };
}

interface AdminVisitRow {
  id: string;
  fullName: string;
  contactPhone: string;
  eventCategory: string;
  preferredVisitDate: string;
  preferredTimeSlot: string;
  interestedOfferKey: string;
  eventDate: string;
  notes: string;
  status: 'REQUESTED' | 'CONFIRMED' | 'VISITED' | 'CANCELLED';
  createdAt: string;
  user: { id: string; name: string; email: string };
  couponClaim: { id: string; claimReference: string; status: string } | null;
}

interface AdminInquiryRow {
  id: string;
  leadSource: string;
  interestedService: string;
  eventCategory: string;
  eventDate: string;
  preferredContactMethod: string;
  contactPhone: string;
  message: string;
  marketingConsent: boolean;
  status: string;
  createdAt: string;
  user: { id: string; name: string; email: string };
}

interface AdminRewardAuditRow {
  id: string;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  actorRole: string;
  detailsJson: string;
  createdAt: string;
}

interface AdminCouponCodeRow {
  id: string;
  codePreview: string;
  title: string;
  couponType: string;
  discountType: string;
  discountValue: number;
  maximumDiscountMinor: number | null;
  minBookingMinor: number | null;
  usageLimit: number;
  usageCount: number;
  officeVerificationRequired: boolean;
  isActive: boolean;
  validUntil: string | null;
  createdAt: string;
}

interface AdminCouponApplicationRow {
  id: string;
  status: string;
  appliedAt: string;
  assignedRewardTitle: string | null;
  assignedRewardNotes: string | null;
  user: { id: string; name: string; email: string; phoneE164?: string | null };
  couponCode: { id: string; codePreview: string; title: string; couponType: string };
}

interface RewardsMetrics {
  registeredCustomers: number;
  welcomeSeenCount: number;
  totalClaims: number;
  pendingClaims: number;
  verifiedClaims: number;
  redeemedClaims: number;
  officeVisitRequests: number;
  confirmedVisits: number;
  totalInquiries: number;
  confirmedBookings: number;
  freeInvitationsCreated: number;
  freeInvitationsPublished: number;
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminRewardsPanel({ token, onFeedback }: AdminRewardsPanelProps) {
  const [loading, setLoading] = useState(true);
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  const [campaign, setCampaign] = useState<AdminCampaign | null>(null);
  const [claims, setClaims] = useState<AdminClaimRow[]>([]);
  const [visits, setVisits] = useState<AdminVisitRow[]>([]);
  const [inquiries, setInquiries] = useState<AdminInquiryRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminRewardAuditRow[]>([]);
  const [metrics, setMetrics] = useState<RewardsMetrics | null>(null);
  const [couponCodes, setCouponCodes] = useState<AdminCouponCodeRow[]>([]);
  const [couponApps, setCouponApps] = useState<AdminCouponApplicationRow[]>([]);

  // STARVNT Coupon Command Center generator state
  const [genTitle, setGenTitle] = useState('STARVNT Office Lucky Coupon');
  const [genType, setGenType] = useState<
    'LUCKY_COUPON' | 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SERVICE' | 'SPECIAL_PACKAGE' | 'OFFICE_VOUCHER'
  >('LUCKY_COUPON');
  const [genDiscountType, setGenDiscountType] = useState<'NONE' | 'PERCENT' | 'FIXED_MINOR'>('PERCENT');
  const [genDiscountVal, setGenDiscountVal] = useState('30');
  const [genMaxDiscountInr, setGenMaxDiscountInr] = useState('25000');
  const [genUsageLimit, setGenUsageLimit] = useState('1');
  const [genCount, setGenCount] = useState('5');
  const [genOfficeRequired, setGenOfficeRequired] = useState(true);
  const [genRewardDesc, setGenRewardDesc] = useState('Eligible for physical verification & reward redemption at STARVNT Madhyamgram office.');
  const [generatingCodes, setGeneratingCodes] = useState(false);
  const [freshCodes, setFreshCodes] = useState<Array<{ id: string; code: string; preview: string }>>([]);

  // Campaign config form state
  const [campaignStatus, setCampaignStatus] = useState<AdminCampaign['campaignStatus']>('PENDING_APPROVAL');
  const [adminApproved, setAdminApproved] = useState(false);
  const [campaignStartAt, setCampaignStartAt] = useState('');
  const [campaignEndAt, setCampaignEndAt] = useState('');
  const [totalInventory, setTotalInventory] = useState('');
  const [guaranteedGiftApproved, setGuaranteedGiftApproved] = useState(true);
  const [officeVisitRequired, setOfficeVisitRequired] = useState(true);
  const [digitalScratchAuthorized, setDigitalScratchAuthorized] = useState(false);
  const [rulesText, setRulesText] = useState('');

  // Per-offer inventory inputs
  const [offerInventories, setOfferInventories] = useState<Record<string, string>>({});

  // Staff QR / Claim Reference Verifier
  const [qrInput, setQrInput] = useState('');
  const [verifyingQr, setVerifyingQr] = useState(false);
  const [verifiedLookup, setVerifiedLookup] = useState<{
    signatureVerified: boolean;
    claim: AdminClaimRow;
  } | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [rewardTitleInput, setRewardTitleInput] = useState('');
  const [rewardNotesInput, setRewardNotesInput] = useState('');
  const [transitioningId, setTransitioningId] = useState<string | null>(null);

  // Claims filter
  const [claimFilter, setClaimFilter] = useState<string>('ALL');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    const res = await apiRequest<{
      campaign: AdminCampaign | null;
      claims: AdminClaimRow[];
      visits: AdminVisitRow[];
      inquiries: AdminInquiryRow[];
      auditLogs: AdminRewardAuditRow[];
      couponCodes?: AdminCouponCodeRow[];
      couponApplications?: AdminCouponApplicationRow[];
      metrics: RewardsMetrics | null;
    }>('/api/admin/rewards/overview', { token });

    if (res.ok && res.data) {
      setCampaign(res.data.campaign);
      setClaims(res.data.claims || []);
      setVisits(res.data.visits || []);
      setInquiries(res.data.inquiries || []);
      setAuditLogs(res.data.auditLogs || []);
      setCouponCodes(res.data.couponCodes || []);
      setCouponApps(res.data.couponApplications || []);
      setMetrics(res.data.metrics);

      if (res.data.campaign) {
        const c = res.data.campaign;
        setCampaignStatus(c.campaignStatus);
        setAdminApproved(c.adminApproved);
        setCampaignStartAt(toDatetimeLocalValue(c.campaignStartAt));
        setCampaignEndAt(toDatetimeLocalValue(c.campaignEndAt));
        setTotalInventory(c.totalCouponInventory !== null ? String(c.totalCouponInventory) : '');
        setGuaranteedGiftApproved(c.guaranteedGiftApproved);
        setOfficeVisitRequired(c.officeVisitRequired);
        setDigitalScratchAuthorized(c.digitalScratchAuthorized);
        setRulesText((c.eligibilityRules || []).join('\n'));
        const invMap: Record<string, string> = {};
        for (const offer of c.offers) {
          invMap[offer.id] = offer.couponInventory !== null ? String(offer.couponInventory) : '';
        }
        setOfferInventories(invMap);
      }
    }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function saveCampaignSettings(
    e?: FormEvent,
    override?: { adminApproved?: boolean; campaignStatus?: AdminCampaign['campaignStatus'] },
  ) {
    if (e) e.preventDefault();
    if (!campaign) return;
    setSavingCampaign(true);
    const nextApproved = override?.adminApproved ?? adminApproved;
    const nextStatus = override?.campaignStatus ?? campaignStatus;
    const parsedRules = rulesText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length >= 2);

    const parsedInv = totalInventory.trim() === '' ? null : Number(totalInventory);

    const res = await apiRequest(`/api/admin/rewards/campaigns/${campaign.id}`, {
      method: 'PATCH',
      token,
      body: {
        campaignStatus: nextStatus,
        adminApproved: nextApproved,
        campaignStartAt: campaignStartAt ? new Date(campaignStartAt).toISOString() : null,
        campaignEndAt: campaignEndAt ? new Date(campaignEndAt).toISOString() : null,
        totalCouponInventory: parsedInv !== null && Number.isFinite(parsedInv) ? parsedInv : null,
        guaranteedGiftApproved,
        officeVisitRequired,
        digitalScratchAuthorized,
        eligibilityRules: parsedRules.length > 0 ? parsedRules : undefined,
      },
    });
    setSavingCampaign(false);

    if (res.ok) {
      onFeedback(
        nextStatus === 'ACTIVE' && nextApproved
          ? 'STARVNT Office Lucky Coupon campaign approved and ACTIVATED live.'
          : `Campaign configuration saved (${nextStatus}).`,
      );
      await loadOverview();
    } else {
      onFeedback(res.error?.message || 'Unable to update campaign settings.');
    }
  }

  async function saveOfferUpdate(offer: AdminOfferRow, nextActive?: boolean) {
    const rawInv = (offerInventories[offer.id] ?? '').trim();
    const parsedInv = rawInv === '' ? null : Number(rawInv);
    const res = await apiRequest(`/api/admin/rewards/offers/${offer.id}`, {
      method: 'PATCH',
      token,
      body: {
        couponInventory: parsedInv !== null && Number.isFinite(parsedInv) ? parsedInv : null,
        isActive: nextActive !== undefined ? nextActive : offer.isActive,
      },
    });
    if (res.ok) {
      onFeedback(`Updated ${offer.badgeText} ${offer.title}.`);
      await loadOverview();
    } else {
      onFeedback(res.error?.message || 'Unable to update offer.');
    }
  }

  async function handleVerifyQr(e: FormEvent) {
    e.preventDefault();
    if (!qrInput.trim()) return;
    setVerifyingQr(true);
    setVerifyError(null);
    setVerifiedLookup(null);

    const res = await apiRequest<{ signatureVerified: boolean; claim: AdminClaimRow }>(
      '/api/admin/rewards/verify-qr',
      {
        method: 'POST',
        token,
        body: { qrOrReference: qrInput.trim() },
      },
    );
    setVerifyingQr(false);

    if (res.ok && res.data) {
      setVerifiedLookup(res.data);
      setRewardTitleInput(res.data.claim.assignedRewardTitle || '');
      setRewardNotesInput(res.data.claim.assignedRewardNotes || '');
    } else {
      setVerifyError(res.error?.message || 'Verification failed.');
    }
  }

  async function transitionClaim(
    claim: AdminClaimRow,
    nextStatus: 'VERIFIED' | 'REWARD_ASSIGNED' | 'REDEEMED' | 'CANCELLED',
    customTitle?: string,
    customNotes?: string,
  ) {
    setTransitioningId(claim.id);
    const res = await apiRequest<{ claim: AdminClaimRow }>(
      `/api/admin/rewards/claims/${claim.id}/transition`,
      {
        method: 'POST',
        token,
        body: {
          nextStatus,
          assignedRewardTitle: customTitle?.trim() || undefined,
          assignedRewardNotes: customNotes?.trim() || undefined,
        },
      },
    );
    setTransitioningId(null);

    if (res.ok && res.data) {
      if (nextStatus === 'VERIFIED') {
        trackCouponClaimVerified({
          offer_key: claim.offer.offerKey,
        });
      } else if (nextStatus === 'REDEEMED') {
        trackRewardRedeemed({
          offer_key: claim.offer.offerKey,
        });
      }
      onFeedback(`Coupon ${claim.claimReference} transitioned to ${nextStatus}.`);
      if (verifiedLookup && verifiedLookup.claim.id === claim.id) {
        setVerifiedLookup({ ...verifiedLookup, claim: res.data.claim });
      }
      await loadOverview();
    } else {
      onFeedback(res.error?.message || 'Unable to update coupon status.');
    }
  }

  async function updateVisitStatus(visitId: string, status: AdminVisitRow['status']) {
    const res = await apiRequest(`/api/admin/rewards/visits/${visitId}`, {
      method: 'PATCH',
      token,
      body: { status },
    });
    if (res.ok) {
      onFeedback(`Office visit request marked ${status}.`);
      await loadOverview();
    } else {
      onFeedback(res.error?.message || 'Unable to update visit status.');
    }
  }

  async function handleExportCsv() {
    setExportingCsv(true);
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await fetch(appPath('/api/admin/rewards/export.csv'), {
        credentials: 'include',
        headers,
      });
      if (!response.ok) {
        onFeedback('Unable to export campaign CSV report.');
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'starvnt-welcome-rewards-report.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      onFeedback('Downloaded formula-safe Welcome Rewards CSV report.');
    } finally {
      setExportingCsv(false);
    }
  }

  const filteredClaims =
    claimFilter === 'ALL' ? claims : claims.filter((claim) => claim.status === claimFilter);

  if (loading && !campaign) {
    return (
      <div className="sv-card p-8 text-center text-xs text-[#9C9080]">
        Loading Welcome Rewards &amp; Physical Office Lucky Coupon governance data...
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="sv-card p-8 text-center text-xs text-amber-300">
        No Welcome Rewards campaign record found. Run database seed to initialize the Madhyamgram Office Lucky Coupon campaign.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner + Status Summary */}
      <div className="sv-card-gold flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wider uppercase">
            <span className="inline-flex items-center gap-1.5 text-[#E5C77B]">
              <Gift className="h-4 w-4" /> STARVNT Welcome Rewards · Physical Office Campaign
            </span>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                campaign.campaignStatus === 'ACTIVE' && campaign.adminApproved
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : campaign.campaignStatus === 'PENDING_APPROVAL'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-red-500/20 text-red-300'
              }`}
            >
              {campaign.campaignStatus}
            </span>
            {campaign.adminApproved ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300">
                <ShieldCheck className="h-3 w-3" /> Super Admin Approved
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] text-amber-300">
                <AlertTriangle className="h-3 w-3" /> Awaiting Super Admin Approval
              </span>
            )}
          </div>
          <h2 className="font-editorial text-2xl text-[#FAF6EE]">{campaign.campaignName}</h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#C7BCAE]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#C9A24B]" />
              {OFFICIAL_STARVNT_OFFICE.address} ({OFFICIAL_STARVNT_OFFICE.landmark})
            </span>
            <span className="inline-flex items-center gap-1 font-mono-tabular">
              <Phone className="h-3.5 w-3.5 text-[#C9A24B]" />
              CALL ONLY: {OFFICIAL_STARVNT_OFFICE.phoneDisplay}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!campaign.adminApproved || campaign.campaignStatus !== 'ACTIVE' ? (
            <button
              type="button"
              disabled={savingCampaign}
              onClick={() => void saveCampaignSettings(undefined, { adminApproved: true, campaignStatus: 'ACTIVE' })}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#0C0B0A] hover:bg-emerald-400 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Activate Office Campaign
            </button>
          ) : (
            <button
              type="button"
              disabled={savingCampaign}
              onClick={() => void saveCampaignSettings(undefined, { campaignStatus: 'PAUSED' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-950/40 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-950/70"
            >
              Pause Campaign
            </button>
          )}
          <button
            type="button"
            disabled={exportingCsv}
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[rgba(201,162,75,0.4)] bg-[#151311] px-3.5 py-2 text-xs font-medium text-[#E5C77B] hover:border-[#C9A24B]"
          >
            <Download className="h-3.5 w-3.5" /> {exportingCsv ? 'Exporting...' : 'Export CSV Report'}
          </button>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#151311] px-3 py-2 text-xs text-[#D8CFC2] hover:border-[#C9A24B]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Live Funnel KPI Grid */}
      {metrics && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Welcome Rewards Seen', value: metrics.welcomeSeenCount, sub: `of ${metrics.registeredCustomers} customers` },
            { label: 'Coupons Claimed', value: metrics.totalClaims, sub: `${metrics.pendingClaims} awaiting office visit` },
            { label: 'Office Verified', value: metrics.verifiedClaims, sub: `${metrics.redeemedClaims} redeemed in-office` },
            { label: 'Office Visits Booked', value: metrics.officeVisitRequests, sub: `${metrics.confirmedVisits} confirmed/visited` },
            { label: 'Service & EMI Leads', value: metrics.totalInquiries, sub: `${metrics.freeInvitationsPublished} free invites live` },
          ].map((stat) => (
            <div key={stat.label} className="sv-card p-4">
              <div className="text-[10px] font-semibold tracking-wider text-[#9C9080] uppercase">{stat.label}</div>
              <div className="font-mono-tabular mt-1.5 text-2xl font-semibold text-[#FAF6EE]">{stat.value}</div>
              <div className="mt-0.5 text-[11px] text-[#B6AA99]">{stat.sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* Madhyamgram Staff Office QR / Claim Verification Desk */}
      <div className="sv-card-gold p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#E5C77B] uppercase">
              <QrCode className="h-4 w-4" /> Madhyamgram Office Verification Desk
            </div>
            <p className="mt-0.5 text-xs text-[#B6AA99]">
              Scan or paste a customer&apos;s signed <span className="font-mono-tabular text-[#E5C77B]">SVLC1|...</span> QR payload or{' '}
              <span className="font-mono-tabular text-[#E5C77B]">SV-LC-XXXXXXXX</span> reference. Verification is read-only until staff explicitly confirm each step.
            </p>
          </div>
        </div>

        <form onSubmit={handleVerifyQr} className="flex flex-col gap-2 sm:flex-row">
          <input
            className="sv-input font-mono-tabular flex-1"
            placeholder="Paste signed QR payload (SVLC1|...) or Claim Reference (SV-LC-...)"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            required
          />
          <button
            type="submit"
            disabled={verifyingQr}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#C9A24B] px-5 py-2.5 text-xs font-semibold text-[#0C0B0A] hover:bg-[#DFB962] disabled:opacity-50"
          >
            <QrCode className="h-4 w-4" /> {verifyingQr ? 'Verifying...' : 'Verify Coupon Pass'}
          </button>
        </form>

        {verifyError && (
          <div className="rounded-md border border-red-500/35 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
            {verifyError}
          </div>
        )}

        {verifiedLookup && (
          <div className="rounded-lg border border-[rgba(201,162,75,0.45)] bg-[#141210] p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tabular text-sm font-bold text-[#E5C77B]">
                    {verifiedLookup.claim.claimReference}
                  </span>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#FAF6EE]">
                    {verifiedLookup.claim.status}
                  </span>
                  {verifiedLookup.signatureVerified ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                      <ShieldCheck className="h-3.5 w-3.5" /> HMAC QR Signature Valid
                    </span>
                  ) : (
                    <span className="text-[11px] text-amber-300">Reference Lookup (Ask customer for signed QR pass)</span>
                  )}
                </div>
                <div className="mt-1 text-xs text-[#FAF6EE]">
                  Customer: <strong>{verifiedLookup.claim.user.name}</strong> ({verifiedLookup.claim.user.email}
                  {verifiedLookup.claim.user.phoneE164 ? ` · ${verifiedLookup.claim.user.phoneE164}` : ''})
                </div>
                <div className="mt-0.5 text-xs text-[#C7BCAE]">
                  Selected Offer: <strong className="text-[#E5C77B]">{verifiedLookup.claim.offer.badgeText}</strong> —{' '}
                  {verifiedLookup.claim.offer.title}
                </div>
                {verifiedLookup.claim.assignedRewardTitle && (
                  <div className="mt-1 text-xs text-emerald-300">
                    Assigned Scratch-Card Reward: <strong>{verifiedLookup.claim.assignedRewardTitle}</strong>
                    {verifiedLookup.claim.assignedRewardNotes ? ` (${verifiedLookup.claim.assignedRewardNotes})` : ''}
                  </div>
                )}
              </div>
            </div>

            {verifiedLookup.claim.status !== 'REDEEMED' && verifiedLookup.claim.status !== 'CANCELLED' && (
              <div className="grid gap-3 border-t border-white/10 pt-3 sm:grid-cols-2">
                <div>
                  <label className="sv-label">Physical Scratch-Card Reward Title (for Assign step)</label>
                  <input
                    className="sv-input"
                    placeholder="e.g. 40% OFF Full Wedding Package or Free Pre+Post Shoot"
                    value={rewardTitleInput}
                    onChange={(e) => setRewardTitleInput(e.target.value)}
                  />
                </div>
                <div>
                  <label className="sv-label">Staff Verification Notes</label>
                  <input
                    className="sv-input"
                    placeholder="e.g. Physical card #108 scratched at Madhyamgram desk"
                    value={rewardNotesInput}
                    onChange={(e) => setRewardNotesInput(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  {['CLAIMED', 'OFFICE_VISIT_REQUESTED', 'VERIFICATION_PENDING'].includes(
                    verifiedLookup.claim.status,
                  ) && (
                    <button
                      type="button"
                      disabled={transitioningId === verifiedLookup.claim.id}
                      onClick={() => void transitionClaim(verifiedLookup.claim, 'VERIFIED')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3.5 py-2 text-xs font-semibold text-[#0C0B0A] hover:bg-sky-400"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> 1. Mark Office Verified
                    </button>
                  )}
                  {verifiedLookup.claim.status === 'VERIFIED' && (
                    <button
                      type="button"
                      disabled={transitioningId === verifiedLookup.claim.id || !rewardTitleInput.trim()}
                      onClick={() =>
                        void transitionClaim(
                          verifiedLookup.claim,
                          'REWARD_ASSIGNED',
                          rewardTitleInput,
                          rewardNotesInput,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#C9A24B] px-3.5 py-2 text-xs font-semibold text-[#0C0B0A] hover:bg-[#DFB962] disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" /> 2. Assign Scratch-Card Reward
                    </button>
                  )}
                  {['VERIFIED', 'REWARD_ASSIGNED'].includes(verifiedLookup.claim.status) && (
                    <button
                      type="button"
                      disabled={transitioningId === verifiedLookup.claim.id}
                      onClick={() =>
                        void transitionClaim(
                          verifiedLookup.claim,
                          'REDEEMED',
                          rewardTitleInput || verifiedLookup.claim.assignedRewardTitle || undefined,
                          rewardNotesInput || undefined,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-[#0C0B0A] hover:bg-emerald-400"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" /> 3. Mark Redeemed (Final)
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={transitioningId === verifiedLookup.claim.id}
                    onClick={() => void transitionClaim(verifiedLookup.claim, 'CANCELLED')}
                    className="inline-flex items-center gap-1.5 rounded-md bg-red-900/50 px-3.5 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/80"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Cancel Pass
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Campaign Governance & Per-Offer Inventory Controls */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={saveCampaignSettings} className="sv-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-xl text-[#FAF6EE]">Campaign Approval &amp; Rules</h3>
            <span className="font-mono-tabular text-[11px] text-[#C9A24B]">Terms v{campaign.termsVersion}</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="sv-label">Campaign Status</label>
              <select
                className="sv-input"
                value={campaignStatus}
                onChange={(e) => setCampaignStatus(e.target.value as AdminCampaign['campaignStatus'])}
              >
                <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="PAUSED">PAUSED</option>
                <option value="ENDED">ENDED</option>
              </select>
            </div>
            <div>
              <label className="sv-label">Global Coupon Cap (Blank = Unlimited)</label>
              <input
                type="number"
                min={1}
                max={100000}
                className="sv-input font-mono-tabular"
                placeholder="e.g. 500"
                value={totalInventory}
                onChange={(e) => setTotalInventory(e.target.value)}
              />
            </div>
            <div>
              <label className="sv-label">Campaign Start Date</label>
              <input
                type="datetime-local"
                className="sv-input font-mono-tabular"
                value={campaignStartAt}
                onChange={(e) => setCampaignStartAt(e.target.value)}
              />
            </div>
            <div>
              <label className="sv-label">Campaign End Date</label>
              <input
                type="datetime-local"
                className="sv-input font-mono-tabular"
                value={campaignEndAt}
                onChange={(e) => setCampaignEndAt(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-white/10 bg-[#11100E] p-3 text-xs">
            <label className="flex items-center gap-2 text-[#FAF6EE]">
              <input
                type="checkbox"
                checked={adminApproved}
                onChange={(e) => setAdminApproved(e.target.checked)}
              />
              <span>Super Admin Approved (required before status can be ACTIVE)</span>
            </label>
            <label className="flex items-center gap-2 text-[#D8CFC2]">
              <input
                type="checkbox"
                checked={guaranteedGiftApproved}
                onChange={(e) => setGuaranteedGiftApproved(e.target.checked)}
              />
              <span>Authorize Guaranteed Gift Bengali headline (লাকি কুপনে জিতুন নিশ্চিত উপহার!)</span>
            </label>
            <label className="flex items-center gap-2 text-[#D8CFC2]">
              <input
                type="checkbox"
                checked={officeVisitRequired}
                onChange={(e) => setOfficeVisitRequired(e.target.checked)}
              />
              <span>Require Madhyamgram Office Visit &amp; Staff Verification</span>
            </label>
            <label className="flex items-center gap-2 text-[#D8CFC2]">
              <input
                type="checkbox"
                checked={digitalScratchAuthorized}
                onChange={(e) => setDigitalScratchAuthorized(e.target.checked)}
              />
              <span>Allow Digital Scratch Reveal (only after staff assigns reward in backend)</span>
            </label>
          </div>

          <div>
            <label className="sv-label">Eligibility Rules (One per line)</label>
            <textarea
              rows={4}
              className="sv-input text-xs"
              value={rulesText}
              onChange={(e) => setRulesText(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={savingCampaign}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#C9A24B] px-4 py-2.5 text-xs font-semibold text-[#0C0B0A] hover:bg-[#DFB962] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {savingCampaign ? 'Saving...' : 'Save Campaign Governance Settings'}
          </button>
        </form>

        {/* Per-Offer Inventory Management */}
        <div className="sv-card p-5 space-y-4">
          <h3 className="font-editorial text-xl text-[#FAF6EE]">4 Signature Offers &amp; Inventory Limits</h3>
          <div className="space-y-3">
            {campaign.offers.map((offer) => (
              <div key={offer.id} className="rounded-lg border border-white/10 bg-[#11100E] p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#E5C77B]">{offer.badgeText}</div>
                    <div className="text-sm font-semibold text-[#FAF6EE]">{offer.title}</div>
                    <div className="text-[11px] text-[#9C9080]">
                      Claimed: <span className="font-mono-tabular text-[#FAF6EE]">{offer.claimedCount}</span>
                      {offer.couponInventory !== null ? ` / ${offer.couponInventory}` : ' (no cap set)'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void saveOfferUpdate(offer, !offer.isActive)}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                      offer.isActive
                        ? 'bg-emerald-700/30 text-emerald-200 hover:bg-emerald-700/50'
                        : 'bg-red-900/40 text-red-200 hover:bg-red-900/60'
                    }`}
                  >
                    {offer.isActive ? 'Active' : 'Paused'}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    placeholder="Inventory cap (blank = none)"
                    className="sv-input font-mono-tabular flex-1 text-xs"
                    value={offerInventories[offer.id] ?? ''}
                    onChange={(e) =>
                      setOfferInventories((prev) => ({ ...prev, [offer.id]: e.target.value }))
                    }
                  />
                  <button
                    type="button"
                    onClick={() => void saveOfferUpdate(offer)}
                    className="rounded-md border border-[rgba(201,162,75,0.4)] px-3 py-2 text-xs font-semibold text-[#E5C77B] hover:border-[#C9A24B]"
                  >
                    Save Cap
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Claimed Lucky Coupons Table */}
      <div className="sv-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-[#C9A24B]" />
            <h3 className="font-editorial text-xl text-[#FAF6EE]">
              Customer Lucky Coupon Claims ({filteredClaims.length})
            </h3>
          </div>
          <select
            className="sv-input w-auto text-xs"
            value={claimFilter}
            onChange={(e) => setClaimFilter(e.target.value)}
          >
            <option value="ALL">All Statuses ({claims.length})</option>
            <option value="CLAIMED">CLAIMED</option>
            <option value="OFFICE_VISIT_REQUESTED">OFFICE_VISIT_REQUESTED</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="REWARD_ASSIGNED">REWARD_ASSIGNED</option>
            <option value="REDEEMED">REDEEMED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        </div>

        {filteredClaims.length === 0 ? (
          <div className="rounded-lg border border-white/10 bg-[#11100E] p-6 text-center text-xs text-[#9C9080]">
            No Lucky Coupon claims match this filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[10px] tracking-wider text-[#9C9080] uppercase">
                <tr>
                  <th className="px-3 py-2.5">Reference</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Selected Offer</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Assigned Reward</th>
                  <th className="px-3 py-2.5 text-right">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredClaims.map((claim) => (
                  <tr key={claim.id}>
                    <td className="px-3 py-2.5 font-mono-tabular font-semibold text-[#E5C77B]">
                      {claim.claimReference}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[#FAF6EE]">{claim.user.name}</div>
                      <div className="text-[11px] text-[#9C9080]">{claim.user.email}</div>
                    </td>
                    <td className="px-3 py-2.5 text-[#D8CFC2]">
                      <span className="font-semibold text-[#E5C77B]">{claim.offer.badgeText}</span> · {claim.offer.title}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                          claim.status === 'REDEEMED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : claim.status === 'VERIFIED' || claim.status === 'REWARD_ASSIGNED'
                              ? 'bg-sky-500/20 text-sky-300'
                              : claim.status === 'CANCELLED'
                                ? 'bg-red-500/20 text-red-300'
                                : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {claim.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-[#B6AA99]">
                      {claim.assignedRewardTitle || 'Pending in-office scratch'}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setQrInput(claim.claimReference);
                          setVerifiedLookup({ signatureVerified: false, claim });
                          setRewardTitleInput(claim.assignedRewardTitle || '');
                          setRewardNotesInput(claim.assignedRewardNotes || '');
                        }}
                        className="rounded border border-[rgba(201,162,75,0.4)] px-2.5 py-1 text-[11px] text-[#E5C77B] hover:border-[#C9A24B]"
                      >
                        Inspect / Verify
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Office Visits & Service/EMI Inquiries */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="sv-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-[#C9A24B]" />
            <h3 className="font-editorial text-xl text-[#FAF6EE]">
              Madhyamgram Office Visit Requests ({visits.length})
            </h3>
          </div>
          {visits.length === 0 ? (
            <div className="rounded border border-white/10 bg-[#11100E] p-6 text-center text-xs text-[#9C9080]">
              No office visits scheduled yet.
            </div>
          ) : (
            <div className="max-h-[380px] space-y-2.5 overflow-y-auto">
              {visits.map((visit) => (
                <div key={visit.id} className="rounded-lg border border-white/10 bg-[#11100E] p-3.5 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#FAF6EE]">
                        {visit.fullName} · <span className="font-mono-tabular text-[#E5C77B]">{visit.contactPhone}</span>
                      </div>
                      <div className="text-[11px] text-[#9C9080]">
                        {visit.preferredVisitDate} ({visit.preferredTimeSlot}) · {visit.eventCategory}
                        {visit.interestedOfferKey ? ` · Offer: ${visit.interestedOfferKey}` : ''}
                        {visit.couponClaim ? ` · Pass: ${visit.couponClaim.claimReference}` : ''}
                      </div>
                    </div>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#E5C77B]">
                      {visit.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['CONFIRMED', 'VISITED', 'CANCELLED'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={visit.status === st}
                        onClick={() => void updateVisitStatus(visit.id, st)}
                        className="rounded border border-white/15 px-2.5 py-1 text-[10px] font-medium text-[#D8CFC2] hover:border-[#C9A24B] disabled:opacity-40"
                      >
                        Mark {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="sv-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#C9A24B]" />
            <h3 className="font-editorial text-xl text-[#FAF6EE]">
              Event Service &amp; EMI Inquiries ({inquiries.length})
            </h3>
          </div>
          {inquiries.length === 0 ? (
            <div className="rounded border border-white/10 bg-[#11100E] p-6 text-center text-xs text-[#9C9080]">
              No rewards or EMI inquiries submitted yet.
            </div>
          ) : (
            <div className="max-h-[380px] space-y-2.5 overflow-y-auto">
              {inquiries.map((inq) => (
                <div key={inq.id} className="rounded-lg border border-white/10 bg-[#11100E] p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#E5C77B]">{inq.interestedService} ({inq.leadSource})</span>
                    <span className="font-mono-tabular text-[10px] text-[#9C9080]">
                      {new Date(inq.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="mt-1 font-medium text-[#FAF6EE]">
                    {inq.user.name} · {inq.contactPhone || inq.user.email} ({inq.preferredContactMethod})
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#9C9080]">
                    {inq.eventCategory || 'Event'}
                    {inq.eventDate ? ` · Date: ${inq.eventDate}` : ''}
                    {inq.message ? ` · "${inq.message}"` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* STARVNT Coupon Command Center (Welcome Rewards 4.0) */}
      <div className="sv-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-[#C9A24B]" />
              <h3 className="font-editorial text-xl text-[#FAF6EE]">
                STARVNT Coupon Command Center (Authorized Codes &amp; Applications)
              </h3>
            </div>
            <p className="text-xs text-[#9C9080] mt-0.5">
              Generate cryptographically random hashed coupon codes (plaintext shown once), pause/resume codes, and verify/redeem applied customer coupons.
            </p>
          </div>
          <span className="font-mono-tabular text-xs text-[#E5C77B]">
            {couponCodes.length} codes · {couponApps.length} applications
          </span>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!campaign) return;
            setGeneratingCodes(true);
            const rawVal = Number(genDiscountVal) || 0;
            const discountValue = genDiscountType === 'FIXED_MINOR' ? Math.round(rawVal * 100) : Math.round(rawVal);
            const maxCapMinor =
              genMaxDiscountInr.trim() !== '' && Number.isFinite(Number(genMaxDiscountInr))
                ? Math.round(Number(genMaxDiscountInr) * 100)
                : null;
            const res = await apiRequest<{
              issuedCodes: Array<{ id: string; code: string; preview: string }>;
            }>('/api/admin/rewards/codes', {
              method: 'POST',
              token,
              body: {
                quantity: Math.min(50, Math.max(1, Number(genCount) || 1)),
                title: genTitle,
                couponType: genType,
                discountType: genDiscountType,
                discountValue,
                maximumDiscountMinor: maxCapMinor,
                usageLimit: Math.max(1, Number(genUsageLimit) || 1),
                officeVerificationRequired: genOfficeRequired,
                rewardDescription: genRewardDesc,
              },
            });
            setGeneratingCodes(false);
            if (res.ok && res.data) {
              setFreshCodes(res.data.issuedCodes || []);
              onFeedback(`Generated ${res.data.issuedCodes?.length || 0} authorized STARVNT coupon code(s).`);
              void loadOverview();
            } else {
              onFeedback(res.error?.message || 'Failed to generate coupon codes.');
            }
          }}
          className="grid gap-3 md:grid-cols-4 rounded-xl border border-white/10 bg-[#11100E] p-4 text-xs"
        >
          <div className="md:col-span-2">
            <label className="block text-[10px] uppercase tracking-wider text-[#9C9080] mb-1">Coupon Title</label>
            <input
              type="text"
              required
              value={genTitle}
              onChange={(e) => setGenTitle(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#0A0A0D] px-3 py-2 text-[#FAF6EE]"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#9C9080] mb-1">Coupon Type</label>
            <select
              value={genType}
              onChange={(e) => setGenType(e.target.value as typeof genType)}
              className="w-full rounded border border-white/15 bg-[#0A0A0D] px-3 py-2 text-[#FAF6EE]"
            >
              <option value="LUCKY_COUPON">Office Lucky Coupon</option>
              <option value="PERCENTAGE">Percentage Discount</option>
              <option value="FIXED_AMOUNT">Fixed INR Discount</option>
              <option value="FREE_SERVICE">Complimentary Service</option>
              <option value="SPECIAL_PACKAGE">Special Package</option>
              <option value="OFFICE_VOUCHER">Office Voucher</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#9C9080] mb-1">Batch Count (1–50)</label>
            <input
              type="number"
              min={1}
              max={50}
              value={genCount}
              onChange={(e) => setGenCount(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#0A0A0D] px-3 py-2 text-[#FAF6EE]"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#9C9080] mb-1">Discount Formula</label>
            <select
              value={genDiscountType}
              onChange={(e) => setGenDiscountType(e.target.value as typeof genDiscountType)}
              className="w-full rounded border border-white/15 bg-[#0A0A0D] px-3 py-2 text-[#FAF6EE]"
            >
              <option value="PERCENT">Percentage (%)</option>
              <option value="FIXED_MINOR">Fixed INR (₹)</option>
              <option value="NONE">Office Scratch / Non-Monetary</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#9C9080] mb-1">
              Value ({genDiscountType === 'PERCENT' ? '%' : genDiscountType === 'FIXED_MINOR' ? '₹' : 'N/A'})
            </label>
            <input
              type="number"
              min={0}
              value={genDiscountVal}
              onChange={(e) => setGenDiscountVal(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#0A0A0D] px-3 py-2 text-[#FAF6EE]"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#9C9080] mb-1">Max Cap (₹, optional)</label>
            <input
              type="number"
              min={0}
              value={genMaxDiscountInr}
              onChange={(e) => setGenMaxDiscountInr(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#0A0A0D] px-3 py-2 text-[#FAF6EE]"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#9C9080] mb-1">Uses Per Code</label>
            <input
              type="number"
              min={1}
              max={1000}
              value={genUsageLimit}
              onChange={(e) => setGenUsageLimit(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#0A0A0D] px-3 py-2 text-[#FAF6EE]"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[10px] uppercase tracking-wider text-[#9C9080] mb-1">Authorized Benefit Note</label>
            <input
              type="text"
              value={genRewardDesc}
              onChange={(e) => setGenRewardDesc(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#0A0A0D] px-3 py-2 text-[#FAF6EE]"
            />
          </div>
          <div className="flex items-end justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#D8CFC2]">
              <input
                type="checkbox"
                checked={genOfficeRequired}
                onChange={(e) => setGenOfficeRequired(e.target.checked)}
              />
              <span>Office Verify</span>
            </label>
            <button
              type="submit"
              disabled={generatingCodes || !campaign}
              className="rounded-lg bg-[#C9A24B] px-4 py-2 text-xs font-bold text-[#09090B] hover:bg-[#E5C77B] disabled:opacity-50 cursor-pointer"
            >
              {generatingCodes ? 'Generating...' : 'Generate Codes'}
            </button>
          </div>
        </form>

        {/* One-time Plaintext Reveal Box */}
        {freshCodes.length > 0 && (
          <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/30 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-emerald-200">
                One-Time Plaintext Reveal — Copy Now (Server stores HMAC hash only)
              </strong>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(freshCodes.map((c) => c.code).join('\n'));
                  onFeedback('Copied generated coupon codes to clipboard.');
                }}
                className="rounded border border-emerald-400/50 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 cursor-pointer"
              >
                Copy All
              </button>
            </div>
            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2 font-mono text-[11px] text-[#FAF6EE]">
              {freshCodes.map((c) => (
                <div key={c.id} className="rounded bg-[#0A0A0D] border border-white/10 px-2.5 py-1.5">
                  {c.code}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active Codes & Customer Applications */}
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#E5C77B]">
              Authorized Codes ({couponCodes.length})
            </h4>
            {couponCodes.length === 0 ? (
              <div className="rounded border border-white/10 bg-[#11100E] p-4 text-xs text-[#9C9080]">
                No custom coupon codes generated yet.
              </div>
            ) : (
              <div className="max-h-[280px] space-y-2 overflow-y-auto text-xs">
                {couponCodes.map((code) => (
                  <div
                    key={code.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#11100E] p-3"
                  >
                    <div>
                      <div className="font-mono font-semibold text-[#E5C77B]">{code.codePreview}</div>
                      <div className="text-[#FAF6EE] font-medium">{code.title}</div>
                      <div className="text-[11px] text-[#9C9080]">
                        Used {code.usageCount}/{code.usageLimit} · {code.couponType}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiRequest(`/api/admin/rewards/codes/${code.id}`, {
                          method: 'PATCH',
                          token,
                          body: { isActive: !code.isActive },
                        });
                        if (res.ok) {
                          onFeedback(`Coupon ${code.codePreview} ${code.isActive ? 'paused' : 'reactivated'}.`);
                          void loadOverview();
                        }
                      }}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        code.isActive
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      }`}
                    >
                      {code.isActive ? 'Active (Pause)' : 'Paused (Enable)'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#E5C77B]">
              Applied Customer Coupons ({couponApps.length})
            </h4>
            {couponApps.length === 0 ? (
              <div className="rounded border border-white/10 bg-[#11100E] p-4 text-xs text-[#9C9080]">
                No customers have applied a coupon code yet.
              </div>
            ) : (
              <div className="max-h-[280px] space-y-2 overflow-y-auto text-xs">
                {couponApps.map((app) => (
                  <div key={app.id} className="rounded-lg border border-white/10 bg-[#11100E] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-[#E5C77B]">{app.couponCode.codePreview}</span> ·{' '}
                        <span className="font-semibold text-[#FAF6EE]">{app.user.name}</span>
                        <div className="text-[11px] text-[#9C9080]">
                          {app.user.email} · {app.couponCode.title}
                        </div>
                      </div>
                      <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#E5C77B]">
                        {app.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['VERIFIED', 'REDEEMED', 'REVOKED'] as const).map((nextSt) => (
                        <button
                          key={nextSt}
                          type="button"
                          disabled={app.status === nextSt}
                          onClick={async () => {
                            const res = await apiRequest(`/api/admin/rewards/applications/${app.id}/transition`, {
                              method: 'POST',
                              token,
                              body: { nextStatus: nextSt },
                            });
                            if (res.ok) {
                              onFeedback(`Application marked ${nextSt}.`);
                              void loadOverview();
                            }
                          }}
                          className="rounded border border-white/15 px-2.5 py-1 text-[10px] font-semibold text-[#D8CFC2] hover:border-[#C9A24B] disabled:opacity-40 cursor-pointer"
                        >
                          Mark {nextSt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rewards Governance Audit Trail */}
      <div className="sv-card p-5 space-y-3">
        <h3 className="font-editorial text-lg text-[#FAF6EE]">Rewards &amp; Office Redemption Audit Trail</h3>
        {auditLogs.length === 0 ? (
          <div className="text-xs text-[#9C9080]">No rewards governance actions logged yet.</div>
        ) : (
          <div className="max-h-[240px] space-y-1.5 overflow-y-auto text-xs">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/10 bg-[#11100E] px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular font-semibold text-[#E5C77B]">{log.action}</span>
                  {log.fromStatus || log.toStatus ? (
                    <span className="text-[#9C9080]">
                      {log.fromStatus || '—'} → {log.toStatus || '—'}
                    </span>
                  ) : null}
                </div>
                <span className="font-mono-tabular text-[10px] text-[#8E8273]">
                  {log.actorRole} · {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
