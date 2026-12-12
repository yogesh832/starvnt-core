import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileText,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  Ticket,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  OFFICIAL_STARVNT_OFFICE,
  type CouponClaimDto,
  type OfficeVisitDto,
  type RewardCampaignDto,
} from '../../data/welcomeRewardsData';
import {
  trackCallButtonClicked,
  trackCouponWalletViewed,
  trackOfficeDirectionsClick,
} from '../../analytics/analytics';

interface AppliedCouponWalletRow {
  id: string;
  status: string;
  appliedAt: string;
  maskedReference: string;
  title: string;
  couponType: string;
  discountType: string;
  discountValue: number;
  maximumDiscountMinor: number | null;
  officeVerificationRequired: boolean;
  validUntil: string | null;
  rewardDescription: string;
  assignedRewardTitle: string | null;
}

interface MyCouponsWalletViewProps {
  mode: 'wallet' | 'detail' | 'terms';
  couponId?: string | null;
  token: string | null;
  onBackToWelcome: () => void;
  onOpenCouponDetail: (id: string) => void;
  onOpenTerms: () => void;
  onOpenApplyCoupon?: () => void;
  onCreateFreeInvitation: () => void;
}

export function MyCouponsWalletView({
  mode,
  couponId,
  token,
  onBackToWelcome,
  onOpenCouponDetail,
  onOpenTerms,
  onOpenApplyCoupon,
  onCreateFreeInvitation,
}: MyCouponsWalletViewProps) {
  const [loading, setLoading] = useState(true);
  const [coupons, setCoupons] = useState<CouponClaimDto[]>([]);
  const [applications, setApplications] = useState<AppliedCouponWalletRow[]>([]);
  const [visits, setVisits] = useState<OfficeVisitDto[]>([]);
  const [singleCoupon, setSingleCoupon] = useState<CouponClaimDto | null>(null);
  const [campaign, setCampaign] = useState<RewardCampaignDto | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const loadData = useCallback(async () => {
    setLoading(true);
    if (mode === 'terms') {
      const res = await apiRequest<{ campaign: RewardCampaignDto | null }>('/api/rewards/campaigns/active', { token });
      if (res.ok && res.data) setCampaign(res.data.campaign);
      setLoading(false);
      return;
    }

    if (mode === 'detail' && couponId) {
      const res = await apiRequest<{ coupon: CouponClaimDto }>(
        `/api/rewards/coupons/${encodeURIComponent(couponId)}`,
        { token },
      );
      if (res.ok && res.data) setSingleCoupon(res.data.coupon);
      setLoading(false);
      return;
    }

    const res = await apiRequest<{
      coupons: CouponClaimDto[];
      applications?: AppliedCouponWalletRow[];
      visits: OfficeVisitDto[];
    }>('/api/rewards/my-coupons', { token });
    if (res.ok && res.data) {
      setCoupons(res.data.coupons || []);
      setApplications(res.data.applications || []);
      setVisits(res.data.visits || []);
      trackCouponWalletViewed({
        coupon_count: (res.data.coupons?.length || 0) + (res.data.applications?.length || 0),
      });
    }
    setLoading(false);
  }, [mode, couponId, token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function copyRef(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(code);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore
    }
  }

  function downloadQrSvg(coupon: CouponClaimDto) {
    if (!coupon.qrSvg) return;
    const blob = new Blob([coupon.qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${coupon.claimReference}-starvnt-pass.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // TERMS & CONDITIONS VIEW (/rewards/terms)
  if (mode === 'terms') {
    return (
      <div className="min-h-screen bg-[#050507] text-[#FAF6EE] py-10 px-4 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-4xl space-y-6">
          <button
            type="button"
            onClick={onBackToWelcome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E7CA85] hover:text-[#FAF6EE] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Welcome Rewards</span>
          </button>

          <div className="rounded-2xl border border-[#C6A64F]/40 bg-[#0D0D14] p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#E7CA85]">
                  OFFICIAL CAMPAIGN TERMS &amp; CUSTOMER PROTECTION
                </p>
                <h1 className="font-display text-3xl font-semibold text-[#FAF6EE] mt-1">
                  STARVNT Welcome Rewards — Terms &amp; Conditions
                </h1>
              </div>
              <span className="font-mono text-xs text-[#E7CA85]">
                Version {campaign?.termsVersion || 'v1.0'}
              </span>
            </div>

            {loading ? (
              <p className="text-xs text-[#BDB5AA]">Loading approved campaign terms...</p>
            ) : (
              <div className="space-y-4 text-sm text-[#D6CFC3] leading-relaxed whitespace-pre-line">
                {campaign?.termsMarkdown ||
                  'Official campaign terms are governed by STARVNT Entertainment, 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir).'}
              </div>
            )}

            <div className="rounded-xl border border-[#C6A64F]/35 bg-[#121015] p-4 space-y-1.5 text-xs">
              <div className="font-bold text-[#E7CA85]">Verified Physical Redemption Office</div>
              <div className="text-[#FAF6EE] font-semibold">{OFFICIAL_STARVNT_OFFICE.brandName}</div>
              <div className="text-[#D6CFC3]">{OFFICIAL_STARVNT_OFFICE.address}</div>
              <div className="text-[#E7CA85]">Landmark: {OFFICIAL_STARVNT_OFFICE.landmark}</div>
              <div className="text-[#D6CFC3]">
                {OFFICIAL_STARVNT_OFFICE.phoneLabel}: {OFFICIAL_STARVNT_OFFICE.phoneDisplay} ·{' '}
                {OFFICIAL_STARVNT_OFFICE.websiteDisplay}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const filteredClaims =
    mode === 'detail'
      ? singleCoupon
        ? [singleCoupon]
        : []
      : coupons.filter((c) => {
          if (statusFilter === 'ALL') return true;
          if (statusFilter === 'ACTIVE') return c.status === 'PENDING_OFFICE_VISIT' || c.status === 'VERIFIED' || c.status === 'REWARD_ASSIGNED';
          if (statusFilter === 'OFFICE_VISIT_PENDING') return c.status === 'PENDING_OFFICE_VISIT';
          return c.status === statusFilter;
        });

  const filteredApplications =
    mode === 'detail'
      ? []
      : applications.filter((a) => {
          if (statusFilter === 'ALL') return true;
          if (statusFilter === 'ACTIVE') return a.status === 'APPLIED' || a.status === 'OFFICE_VISIT_PENDING' || a.status === 'VERIFIED';
          return a.status === statusFilter;
        });

  const displayedList = filteredClaims;

  return (
    <div className="min-h-screen bg-[#050507] text-[#FAF6EE] py-10 px-4 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBackToWelcome}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E7CA85] hover:text-[#FAF6EE] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to STARVNT Welcome Rewards</span>
            </button>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#FAF6EE] flex items-center gap-3">
              <Wallet className="h-7 w-7 text-[#E7CA85]" />
              <span>{mode === 'detail' ? 'Lucky Coupon Office Pass' : 'My Coupon Wallet'}</span>
            </h1>
            <p className="text-xs text-[#CFC7B9]">
              Present your server-signed QR pass or applied coupon at {OFFICIAL_STARVNT_OFFICE.brandName},{' '}
              {OFFICIAL_STARVNT_OFFICE.address} ({OFFICIAL_STARVNT_OFFICE.landmark}).
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {onOpenApplyCoupon && (
              <button
                type="button"
                onClick={onOpenApplyCoupon}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#C6A64F]/60 bg-[#1B150B] px-4 py-2 text-xs font-semibold text-[#E7CA85] hover:bg-[#261D0E] cursor-pointer"
              >
                <Ticket className="h-3.5 w-3.5" />
                <span>Apply Coupon Code</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenTerms}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-[#D6CFC3] hover:text-[#FAF6EE] cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Terms</span>
            </button>
            <button
              type="button"
              onClick={onCreateFreeInvitation}
              className="min-h-[40px] rounded-xl bg-[#C6A64F] px-4 py-2 text-xs font-bold text-[#050507] hover:bg-[#E7CA85] cursor-pointer"
            >
              Create Free Invitation
            </button>
          </div>
        </div>

        {mode === 'wallet' && (
          <div className="flex flex-wrap gap-2">
            {(['ALL', 'ACTIVE', 'APPLIED', 'OFFICE_VISIT_PENDING', 'VERIFIED', 'REDEEMED', 'EXPIRED'] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[34px] rounded-lg px-3 py-1 text-[11px] font-semibold uppercase tracking-wider cursor-pointer transition ${
                    statusFilter === st
                      ? 'bg-[#C6A64F] text-[#050507]'
                      : 'border border-white/15 bg-[#0D0D14] text-[#CFC7B9] hover:border-[#C6A64F]/60'
                  }`}
                >
                  {st.replace(/_/g, ' ')}
                </button>
              ),
            )}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-[#0D0D14] p-8 text-center text-xs text-[#BDB5AA]">
            Loading your rewards wallet...
          </div>
        ) : displayedList.length === 0 && filteredApplications.length === 0 ? (
          <div className="rounded-2xl border border-[#C6A64F]/30 bg-[#0D0D14] p-8 text-center space-y-4">
            <Ticket className="h-10 w-10 text-[#E7CA85] mx-auto" />
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                {statusFilter === 'ALL' ? 'No Coupons in Wallet Yet' : `No ${statusFilter.replace(/_/g, ' ')} Coupons`}
              </h2>
              <p className="text-xs text-[#BDB5AA] max-w-md mx-auto">
                Apply an authorized STARVNT coupon code or choose your preferred Lucky Coupon for our Madhyamgram office.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5">
              {onOpenApplyCoupon && (
                <button
                  type="button"
                  onClick={onOpenApplyCoupon}
                  className="min-h-[44px] rounded-xl bg-[#C6A64F] px-6 py-2.5 text-xs font-bold text-[#050507] hover:bg-[#E7CA85] cursor-pointer"
                >
                  Apply Coupon Code
                </button>
              )}
              <button
                type="button"
                onClick={onBackToWelcome}
                className="min-h-[44px] rounded-xl border border-[#C6A64F]/50 px-6 py-2.5 text-xs font-bold text-[#E7CA85] hover:bg-[#19140B] cursor-pointer"
              >
                Explore Welcome Rewards
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {filteredApplications.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-[#E7CA85]">
                  Applied STARVNT Coupon Codes ({filteredApplications.length})
                </h2>
                <div className="grid md:grid-cols-2 gap-4">
                  {filteredApplications.map((app) => (
                    <div
                      key={app.id}
                      className="rounded-2xl border border-[#C6A64F]/45 bg-gradient-to-br from-[#1C160B] via-[#0E0D14] to-[#140F1C] p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs text-[#E7CA85]">{app.maskedReference}</div>
                          <h3 className="font-display text-xl font-semibold text-[#FAF6EE]">
                            {app.title}
                          </h3>
                        </div>
                        <span className="px-2.5 py-1 rounded border border-[#E7CA85]/45 bg-[#050507] text-[10px] font-bold uppercase text-[#E7CA85]">
                          {app.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-[#CFC7B9]">
                        {app.assignedRewardTitle || app.rewardDescription}
                      </p>
                      <div className="text-[11px] text-[#BDB5AA] space-y-1">
                        <div>Applied: {new Date(app.appliedAt).toLocaleString('en-IN')}</div>
                        {app.officeVerificationRequired && (
                          <div className="text-[#E7CA85]">
                            Redeem at: {OFFICIAL_STARVNT_OFFICE.address} ({OFFICIAL_STARVNT_OFFICE.landmark})
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {displayedList.map((coupon) => (
              <div
                key={coupon.id}
                className="rounded-2xl border-2 border-[#C6A64F]/55 bg-gradient-to-br from-[#231A0D] via-[#0E0D14] to-[#230B14] p-6 sm:p-7 space-y-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-dashed border-[#C6A64F]/40 pb-4">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#E7CA85]">
                      STARVNT EXCLUSIVE · PHYSICAL OFFICE LUCKY COUPON
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#FAF6EE] mt-0.5">
                      {coupon.offer.badgeText} {coupon.offer.title}
                    </h2>
                    <div className="font-mono text-sm font-bold text-[#E7CA85] mt-1">
                      Reference: {coupon.claimReference}
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-md border border-[#E7CA85]/50 bg-[#0A0A0F] text-xs font-bold uppercase tracking-wider text-[#E7CA85]">
                    {coupon.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="grid md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-7 space-y-3 text-xs text-[#D6CFC3]">
                    <div className="flex items-start gap-2.5">
                      <MapPin className="h-4 w-4 text-[#E7CA85] shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-[#FAF6EE]">{OFFICIAL_STARVNT_OFFICE.brandName}</strong>
                        <div>{OFFICIAL_STARVNT_OFFICE.address}</div>
                        <div className="text-[#E7CA85]">Landmark: {OFFICIAL_STARVNT_OFFICE.landmark}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>
                        Issued on {new Date(coupon.createdAt).toLocaleString('en-IN')}
                        {coupon.expiresAt
                          ? ` · Valid until ${new Date(coupon.expiresAt).toLocaleDateString('en-IN')}`
                          : ''}
                      </span>
                    </div>

                    {coupon.assignedRewardTitle && (
                      <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/35 p-3.5 text-emerald-200 space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider">
                          Verified Office Assigned Reward
                        </div>
                        <div className="text-sm font-semibold text-[#FAF6EE]">
                          {coupon.assignedRewardTitle}
                        </div>
                        {coupon.assignedRewardNotes && (
                          <div className="text-xs text-emerald-100">{coupon.assignedRewardNotes}</div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => void copyRef(coupon.claimReference)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#C6A64F] px-3.5 py-2 text-xs font-bold text-[#050507] cursor-pointer"
                      >
                        {copiedId === coupon.claimReference ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedId === coupon.claimReference ? 'Copied' : 'Copy Reference'}</span>
                      </button>

                      {coupon.qrSvg && (
                        <button
                          type="button"
                          onClick={() => downloadQrSvg(coupon)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3.5 py-2 text-xs font-semibold text-[#FAF6EE] hover:border-[#E7CA85] cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download QR</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3.5 py-2 text-xs font-semibold text-[#FAF6EE] hover:border-[#E7CA85] cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Print Office Pass</span>
                      </button>

                      {mode === 'wallet' && (
                        <button
                          type="button"
                          onClick={() => onOpenCouponDetail(coupon.id)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#E7CA85]/50 px-3.5 py-2 text-xs font-semibold text-[#E7CA85] cursor-pointer"
                        >
                          <span>Full Pass View</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="md:col-span-5 flex flex-col items-center justify-center rounded-xl border border-[#C6A64F]/40 bg-[#0A0A0F] p-5 text-center space-y-2">
                    {coupon.qrSvg && (
                      <div
                        className="w-40 h-40 rounded-lg bg-[#FAF6EE] p-1.5 overflow-hidden"
                        dangerouslySetInnerHTML={{ __html: coupon.qrSvg }}
                      />
                    )}
                    <div className="text-[11px] font-mono text-[#E7CA85]">
                      Show at Madhyamgram Office
                    </div>
                    <div className="flex items-center gap-3 pt-1">
                      <a
                        href={OFFICIAL_STARVNT_OFFICE.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackOfficeDirectionsClick({ source: 'coupon_wallet' })}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#38BDF8] hover:underline"
                      >
                        <Compass className="h-3.5 w-3.5" />
                        <span>Directions</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={OFFICIAL_STARVNT_OFFICE.phoneHref}
                        onClick={() => trackCallButtonClicked({ context: 'coupon_wallet' })}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E7CA85] hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>Call Only</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Office Visit History */}
        {mode === 'wallet' && visits.length > 0 && (
          <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-6 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#E7CA85]">
              Madhyamgram Office Visit Requests
            </h2>
            <div className="divide-y divide-white/10">
              {visits.map((v) => (
                <div key={v.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[#FAF6EE]">
                      {v.eventCategory} · {v.preferredVisitDate} ({v.preferredTimeSlot})
                    </div>
                    <div className="text-[#BDB5AA]">
                      {OFFICIAL_STARVNT_OFFICE.address} ({OFFICIAL_STARVNT_OFFICE.landmark})
                    </div>
                  </div>
                  <span className="font-mono text-[11px] px-2.5 py-1 rounded border border-[#C6A64F]/40 text-[#E7CA85]">
                    {v.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
