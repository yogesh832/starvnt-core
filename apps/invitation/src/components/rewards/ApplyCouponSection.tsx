import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Compass,
  ExternalLink,
  Gift,
  Lock,
  MapPin,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
  Upload,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  OFFICIAL_STARVNT_OFFICE,
  playSubtleRewardChime,
  type RewardsLocale,
} from '../../data/welcomeRewardsData';
import {
  trackCallButtonClicked,
  trackContinueToFreeInvitation,
  trackCouponApplyFailed,
  trackCouponApplyStarted,
  trackCouponApplySuccess,
  trackCouponQrScanStarted,
  trackCouponRewardRevealed,
  trackCouponSectionViewed,
  trackOfficeDirectionsClick,
  trackOfficeVisitRequested,
} from '../../analytics/analytics';

export type CouponUiState =
  | 'IDLE'
  | 'TYPING'
  | 'QR_SCANNER_OPEN'
  | 'VALIDATING'
  | 'APPLYING'
  | 'APPLIED_REVEAL'
  | 'OFFICE_VISIT_REQUIRED'
  | 'ALREADY_APPLIED'
  | 'INVALID_CODE'
  | 'EXPIRED_CODE'
  | 'NOT_YET_ACTIVE'
  | 'NOT_ELIGIBLE'
  | 'CAMPAIGN_UNAVAILABLE'
  | 'REDEEMED'
  | 'PUBLIC_CAMPAIGN_QR';

export interface ValidatedCouponPayload {
  id: string;
  campaignId: string;
  campaignName: string;
  maskedReference: string;
  couponType: string;
  title: string;
  status: string;
  officeVerificationRequired: boolean;
  eligibleCategories: string[];
  rewardDescription: string;
  assignedRewardTitle: string | null;
  validFrom: string | null;
  validUntil: string | null;
  termsVersion: string;
  discountType: string;
  discountValue: number;
  maximumDiscountMinor: number | null;
  minBookingMinor: number | null;
}

export interface AppliedCouponPayload {
  id: string;
  status: string;
  appliedAt: string;
  officeVisitDate?: string | null;
  officeVisitSlot?: string | null;
  assignedRewardTitle?: string | null;
  assignedRewardNotes?: string | null;
  coupon: ValidatedCouponPayload;
}

interface ApplyCouponSectionProps {
  token: string | null;
  locale?: RewardsLocale;
  standalone?: boolean;
  onClaimLuckyCouponClick?: () => void;
  onOpenWallet?: () => void;
  onBackToWelcome?: () => void;
  onContinueToFreeInvitation?: () => void;
  onAppliedSuccess?: () => void;
}

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface BrowserBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<BarcodeDetectorResult[]>;
}

const APPLY_COPY: Record<
  RewardsLocale,
  {
    eyebrow: string;
    heading: string;
    subtitle: string;
    placeholder: string;
    paste: string;
    scanQr: string;
    validateBtn: string;
    applyBtn: string;
    scratchLockedTitle: string;
    scratchLockedBody: string;
    noCouponTitle: string;
    noCouponBody: string;
    claimCta: string;
    freeInviteNote: string;
  }
> = {
  en: {
    eyebrow: 'STARVNT WELCOME REWARDS 4.0 · SMART COUPON ENGINE',
    heading: 'Have a STARVNT Lucky Coupon? Apply It Now',
    subtitle:
      'Enter or scan your authorized STARVNT coupon code or office QR pass. Your code is validated live against STARVNT records and saved securely to your Coupon Wallet.',
    placeholder: 'Enter coupon code (e.g. STARVNT-XXXX-XXXX)',
    paste: 'Paste Code',
    scanQr: 'Scan Coupon QR Code',
    validateBtn: 'Verify Code',
    applyBtn: 'Apply Coupon',
    scratchLockedTitle: 'YOUR SURPRISE IS WAITING',
    scratchLockedBody:
      'Authorized physical Lucky Coupons are scratched and verified in person at our Madhyamgram office — never simulated with random spins.',
    noCouponTitle: "DON'T HAVE A COUPON YET?",
    noCouponBody:
      'Choose one of our 4 signature celebration offers and generate your personalized Madhyamgram office Lucky Coupon pass.',
    claimCta: 'CLAIM MY LUCKY COUPON',
    freeInviteNote:
      'Creating & publishing digital invitations on STARVNT INVITE is always 100% FREE (₹0) — no coupon is ever required.',
  },
  bn: {
    eyebrow: 'STARVNT ওয়েলকাম রিওয়ার্ডস ৪.০ · স্মার্ট কুপন ইঞ্জিন',
    heading: 'STARVNT লাকি কুপন আছে? এখনই অ্যাপ্লাই করুন',
    subtitle:
      'আপনার অনুমোদিত STARVNT কুপন কোড লিখুন বা QR পাস স্ক্যান করুন। সার্ভার থেকে যাচাই হয়ে আপনার কুপন ওয়ালেটে সুরক্ষিত থাকবে।',
    placeholder: 'কুপন কোড লিখুন (যেমন STARVNT-XXXX-XXXX)',
    paste: 'কোড পেস্ট করুন',
    scanQr: 'কুপন QR স্ক্যান করুন',
    validateBtn: 'যাচাই করুন',
    applyBtn: 'কুপন অ্যাপ্লাই করুন',
    scratchLockedTitle: 'আপনার সারপ্রাইজ অপেক্ষা করছে',
    scratchLockedBody:
      'অনুমোদিত লাকি কুপন আমাদের মধ্যমগ্রাম অফিসে সরাসরি স্ক্র্যাচ ও যাচাই করা হয় — কোনো ভুয়া র‍্যান্ডম স্পিন নয়।',
    noCouponTitle: 'এখনো কুপন পাননি?',
    noCouponBody:
      'আমাদের ৪টি বিশেষ ইভেন্ট অফার থেকে আপনার পছন্দের লাকি কুপন বেছে নিন এবং মধ্যমগ্রাম অফিসে এসে দাবি করুন।',
    claimCta: 'আমার লাকি কুপন দাবি করুন',
    freeInviteNote:
      'STARVNT INVITE-এ ডিজিটাল নিমন্ত্রণপত্র তৈরি ও প্রকাশ করা সর্বদা ১০০% ফ্রি (₹০) — কোনো কুপন লাগে না।',
  },
  hi: {
    eyebrow: 'STARVNT वेलकम रिवॉर्ड्स 4.0 · स्मार्ट कूपन इंजन',
    heading: 'STARVNT लकी कूपन है? अभी अप्लाई करें',
    subtitle:
      'अपना अधिकृत STARVNT कूपन कोड दर्ज करें या QR पास स्कैन करें। सर्वर पर लाइव सत्यापन के बाद यह आपके कूपन वॉलेट में सेव हो जाएगा।',
    placeholder: 'कूपन कोड दर्ज करें (जैसे STARVNT-XXXX-XXXX)',
    paste: 'कोड पेस्ट करें',
    scanQr: 'कूपन QR स्कैन करें',
    validateBtn: 'कोड जांचें',
    applyBtn: 'कूपन अप्लाई करें',
    scratchLockedTitle: 'आपका सरप्राइज़ इंतजार कर रहा है',
    scratchLockedBody:
      'अधिकृत फिजिकल लकी कूपन हमारे मध्यमग्राम ऑफिस में व्यक्तिगत रूप से स्क्रैच और सत्यापित किए जाते हैं।',
    noCouponTitle: 'अभी तक कूपन नहीं मिला?',
    noCouponBody:
      'हमारे 4 खास सेलिब्रेशन ऑफ़र में से अपना लकी कूपन चुनें और मध्यमग्राम ऑफिस पास प्राप्त करें।',
    claimCta: 'मेरा लकी कूपन क्लेम करें',
    freeInviteNote:
      'STARVNT INVITE पर डिजिटल निमंत्रण बनाना और शेयर करना हमेशा 100% मुफ्त (₹0) है — किसी कूपन की आवश्यकता नहीं।',
  },
};

function mapStatusToUiState(statusCode: string): CouponUiState {
  switch (statusCode) {
    case 'VALID':
      return 'APPLIED_REVEAL';
    case 'ALREADY_APPLIED':
      return 'ALREADY_APPLIED';
    case 'EXPIRED':
      return 'EXPIRED_CODE';
    case 'NOT_YET_ACTIVE':
      return 'NOT_YET_ACTIVE';
    case 'NOT_ELIGIBLE':
      return 'NOT_ELIGIBLE';
    case 'CAMPAIGN_UNAVAILABLE':
      return 'CAMPAIGN_UNAVAILABLE';
    case 'REDEEMED':
      return 'REDEEMED';
    case 'PUBLIC_CAMPAIGN_QR':
      return 'PUBLIC_CAMPAIGN_QR';
    default:
      return 'INVALID_CODE';
  }
}

function formatDiscountLabel(coupon: ValidatedCouponPayload): string {
  if (coupon.assignedRewardTitle) return coupon.assignedRewardTitle;
  if (coupon.discountType === 'PERCENT' && coupon.discountValue > 0) {
    const cap =
      coupon.maximumDiscountMinor != null
        ? ` (up to ₹${Math.round(coupon.maximumDiscountMinor / 100).toLocaleString('en-IN')})`
        : '';
    return `${coupon.discountValue}% OFF${cap}`;
  }
  if (coupon.discountType === 'FIXED_MINOR' && coupon.discountValue > 0) {
    return `₹${Math.round(coupon.discountValue / 100).toLocaleString('en-IN')} OFF`;
  }
  return 'Office Lucky Scratch & Verification Eligible';
}

export function ApplyCouponSection({
  token,
  locale = 'en',
  standalone = false,
  onClaimLuckyCouponClick,
  onOpenWallet,
  onBackToWelcome,
  onContinueToFreeInvitation,
  onAppliedSuccess,
}: ApplyCouponSectionProps) {
  const [activeLocale, setActiveLocale] = useState<RewardsLocale>(locale);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [entryMethod, setEntryMethod] = useState<'manual' | 'paste' | 'qr_scan' | 'qr_upload'>('manual');
  const [uiState, setUiState] = useState<CouponUiState>('IDLE');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [validatedCoupon, setValidatedCoupon] = useState<ValidatedCouponPayload | null>(null);
  const [appliedRecord, setAppliedRecord] = useState<AppliedCouponPayload | null>(null);
  const [clipboardFeedback, setClipboardFeedback] = useState<string | null>(null);

  // QR Scanner Modal state
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'starting' | 'active' | 'unsupported' | 'denied'>('idle');
  const [qrError, setQrError] = useState<string | null>(null);
  const [manualQrText, setManualQrText] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanRafRef = useRef<number | null>(null);

  // Office visit scheduler inside applied reveal
  const [visitFullName, setVisitFullName] = useState('');
  const [visitPhone, setVisitPhone] = useState('');
  const [visitDate, setVisitDate] = useState('');
  const [visitSlot, setVisitSlot] = useState('11:00 AM – 01:00 PM');
  const [visitNotes, setVisitNotes] = useState('');
  const [visitBusy, setVisitBusy] = useState(false);
  const [visitSaved, setVisitSaved] = useState(false);

  useEffect(() => {
    setActiveLocale(locale);
  }, [locale]);

  useEffect(() => {
    trackCouponSectionViewed({ source: standalone ? 'standalone_route' : 'welcome_rewards', locale: activeLocale });
  }, [standalone, activeLocale]);

  const stopCameraTracks = useCallback(() => {
    if (scanRafRef.current !== null) {
      cancelAnimationFrame(scanRafRef.current);
      scanRafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCameraTracks();
    };
  }, [stopCameraTracks]);

  const copy = APPLY_COPY[activeLocale];

  async function runValidation(rawInput: string, sourceMethod: 'manual' | 'paste' | 'qr_scan' | 'qr_upload') {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      setUiState('INVALID_CODE');
      setStatusMessage('Please enter a valid STARVNT coupon code or scan a coupon QR pass.');
      return;
    }

    setUiState('VALIDATING');
    setStatusMessage('');
    setValidatedCoupon(null);
    trackCouponApplyStarted({ entry_method: sourceMethod });

    const res = await apiRequest<{
      valid: boolean;
      statusCode: string;
      message: string;
      coupon?: ValidatedCouponPayload;
    }>('/api/rewards/coupons/validate', {
      method: 'POST',
      token,
      body: { code: trimmed },
    });

    if (!res.ok || !res.data) {
      setUiState('INVALID_CODE');
      setStatusMessage(res.error?.message || 'Unable to verify coupon right now. Please try again.');
      trackCouponApplyFailed({ reason_code: res.error?.code || 'NETWORK_ERROR' });
      return;
    }

    const { valid, statusCode, message, coupon } = res.data;
    setStatusMessage(message);
    if (coupon) {
      setValidatedCoupon(coupon);
    }

    if (valid && coupon) {
      setUiState('TYPING');
      playSubtleRewardChime(soundEnabled);
    } else {
      setUiState(mapStatusToUiState(statusCode));
      trackCouponApplyFailed({ reason_code: statusCode });
    }
  }

  async function handleApplySubmit(e?: FormEvent, overrideRaw?: string, sourceMethod?: 'manual' | 'paste' | 'qr_scan' | 'qr_upload') {
    if (e) e.preventDefault();
    const raw = (overrideRaw ?? codeInput).trim();
    const method = sourceMethod ?? entryMethod;
    if (!raw) {
      setUiState('INVALID_CODE');
      setStatusMessage('Please enter your STARVNT coupon code before applying.');
      return;
    }

    setUiState('APPLYING');
    setStatusMessage('');
    trackCouponApplyStarted({ entry_method: method });

    const res = await apiRequest<{
      statusCode: string;
      alreadyApplied?: boolean;
      message: string;
      application?: AppliedCouponPayload & Partial<ValidatedCouponPayload>;
    }>('/api/rewards/coupons/apply', {
      method: 'POST',
      token,
      body: { code: raw },
    });

    if (!res.ok || !res.data) {
      const code = res.error?.code || 'APPLY_FAILED';
      setUiState(mapStatusToUiState(code));
      setStatusMessage(res.error?.message || 'Could not apply this coupon. Please check the code and try again.');
      trackCouponApplyFailed({ reason_code: code });
      return;
    }

    const { statusCode, alreadyApplied, message, application } = res.data;
    setStatusMessage(message);

    if (application) {
      const couponObj: ValidatedCouponPayload =
        application.coupon ||
        validatedCoupon || {
          id: application.id,
          campaignId: '',
          campaignName: 'STARVNT Welcome Rewards',
          maskedReference: application.maskedReference || raw.slice(0, 16),
          couponType: application.couponType || 'LUCKY_COUPON',
          title: application.title || 'STARVNT Authorized Coupon',
          status: application.status,
          officeVerificationRequired: application.officeVerificationRequired ?? true,
          eligibleCategories: [],
          rewardDescription: application.rewardDescription || message,
          assignedRewardTitle: application.assignedRewardTitle || null,
          validFrom: null,
          validUntil: application.validUntil || null,
          termsVersion: 'v1.0',
          discountType: application.discountType || 'NONE',
          discountValue: application.discountValue || 0,
          maximumDiscountMinor: application.maximumDiscountMinor ?? null,
          minBookingMinor: null,
        };
      const normalizedApp: AppliedCouponPayload = {
        id: application.id,
        status: application.status,
        appliedAt: application.appliedAt || new Date().toISOString(),
        coupon: couponObj,
      };
      setAppliedRecord(normalizedApp);
      setValidatedCoupon(couponObj);

      if (alreadyApplied || statusCode === 'ALREADY_APPLIED') {
        setUiState('ALREADY_APPLIED');
      } else {
        setUiState(couponObj.officeVerificationRequired ? 'OFFICE_VISIT_REQUIRED' : 'APPLIED_REVEAL');
        playSubtleRewardChime(soundEnabled);
        trackCouponApplySuccess({
          coupon_type: couponObj.couponType,
          office_visit_required: couponObj.officeVerificationRequired,
          entry_method: method,
        });
        trackCouponRewardRevealed({
          coupon_type: couponObj.couponType,
          office_visit_required: couponObj.officeVerificationRequired,
        });
        onAppliedSuccess?.();
      }
    } else {
      setUiState(mapStatusToUiState(statusCode));
      trackCouponApplyFailed({ reason_code: statusCode });
    }
  }

  async function handlePasteClipboard() {
    setClipboardFeedback(null);
    try {
      if (!navigator.clipboard?.readText) {
        setClipboardFeedback('Clipboard paste is unavailable in this browser. Please paste manually.');
        return;
      }
      const pasted = (await navigator.clipboard.readText()).trim();
      if (!pasted) {
        setClipboardFeedback('Clipboard is empty.');
        return;
      }
      setCodeInput(pasted.toUpperCase());
      setEntryMethod('paste');
      setUiState('TYPING');
      setClipboardFeedback('Code pasted. Ready to verify or apply.');
    } catch {
      setClipboardFeedback('Browser blocked clipboard access. Press Ctrl+V / Cmd+V in the code field.');
    }
  }

  async function openQrScanner() {
    setQrModalOpen(true);
    setQrError(null);
    setManualQrText('');
    setUiState('QR_SCANNER_OPEN');
    trackCouponQrScanStarted({ mode: 'camera' });

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('unsupported');
      setQrError('Live camera access is unavailable on this device. Upload a QR screenshot or enter the code manually.');
      return;
    }

    setCameraStatus('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraStatus('active');

      const DetectorCtor = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => BrowserBarcodeDetector }).BarcodeDetector;
      if (!DetectorCtor) {
        setQrError('Live QR auto-detection is not built into this browser. Upload a QR image or type the coupon code below.');
        return;
      }

      const detector = new DetectorCtor({ formats: ['qr_code'] });
      const tick = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          if (videoRef.current.readyState >= 2) {
            const barcodes = await detector.detect(videoRef.current);
            const rawVal = barcodes[0]?.rawValue?.trim();
            if (rawVal) {
              closeQrScanner();
              handleDecodedQrValue(rawVal, 'qr_scan');
              return;
            }
          }
        } catch {
          // Continue scanning
        }
        scanRafRef.current = requestAnimationFrame(() => {
          void tick();
        });
      };
      scanRafRef.current = requestAnimationFrame(() => {
        void tick();
      });
    } catch {
      setCameraStatus('denied');
      setQrError('Camera permission was declined or unavailable. You can upload a QR image or enter your code manually.');
    }
  }

  function closeQrScanner() {
    stopCameraTracks();
    setQrModalOpen(false);
    setCameraStatus('idle');
    if (uiState === 'QR_SCANNER_OPEN') {
      setUiState(codeInput.trim() ? 'TYPING' : 'IDLE');
    }
  }

  function handleDecodedQrValue(rawVal: string, source: 'qr_scan' | 'qr_upload') {
    // Strictly never navigate to arbitrary URLs or auto-redeem on scan!
    // Pass scanned payload to server-side validation so public campaign QR vs private coupon QR is honestly distinguished.
    const clean = rawVal.trim();
    if (!clean) return;
    setCodeInput(clean);
    setEntryMethod(source);
    void runValidation(clean, source);
  }

  async function handleQrImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrError(null);
    trackCouponQrScanStarted({ mode: 'image_upload' });

    const DetectorCtor = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => BrowserBarcodeDetector }).BarcodeDetector;
    if (!DetectorCtor) {
      setQrError('This browser cannot decode QR images offline. Please enter the code printed under the QR.');
      return;
    }

    try {
      const bitmap = await createImageBitmap(file);
      const detector = new DetectorCtor({ formats: ['qr_code'] });
      const results = await detector.detect(bitmap);
      bitmap.close();
      const rawVal = results[0]?.rawValue?.trim();
      if (!rawVal) {
        setQrError('No QR code detected in this image. Please try a clearer photo or type the coupon code.');
        return;
      }
      closeQrScanner();
      handleDecodedQrValue(rawVal, 'qr_upload');
    } catch {
      setQrError('Could not read the uploaded image. Please enter the coupon code printed on your pass.');
    }
  }

  async function handleScheduleOfficeVisit(e: FormEvent) {
    e.preventDefault();
    if (!appliedRecord || !visitDate) return;
    setVisitBusy(true);
    const res = await apiRequest(`/api/rewards/coupons/${encodeURIComponent(appliedRecord.id)}/office-visit`, {
      method: 'POST',
      token,
      body: {
        fullName: visitFullName.trim() || 'STARVNT Guest',
        contactPhone: visitPhone.trim() || '+919403891095',
        preferredVisitDate: visitDate,
        preferredTimeSlot: visitSlot,
        notes: visitNotes,
      },
    });
    setVisitBusy(false);
    if (res.ok) {
      setVisitSaved(true);
      trackOfficeVisitRequested({
        source: 'apply_coupon_reveal',
        coupon_type: appliedRecord.coupon.couponType,
      });
    }
  }

  const isBusy = uiState === 'VALIDATING' || uiState === 'APPLYING';
  const isErrorState =
    uiState === 'INVALID_CODE' ||
    uiState === 'EXPIRED_CODE' ||
    uiState === 'NOT_YET_ACTIVE' ||
    uiState === 'NOT_ELIGIBLE' ||
    uiState === 'CAMPAIGN_UNAVAILABLE' ||
    uiState === 'REDEEMED';
  const isSuccessState = uiState === 'APPLIED_REVEAL' || uiState === 'OFFICE_VISIT_REQUIRED';

  const cardBody = (
    <section
      id="apply-coupon-section"
      className="relative overflow-hidden rounded-3xl border border-[#C6A64F]/40 bg-gradient-to-br from-[#0A0A0F] via-[#0E0C12] to-[#050507] text-[#FAF6EE] shadow-2xl"
    >
      {/* Subtle volumetric champagne-gold spotlight & Aura+ violet rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-64 w-[36rem] rounded-full bg-[#C6A64F]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-0 h-56 w-56 rounded-full bg-[#7251B5]/15 blur-3xl"
      />

      <div className="relative z-10 p-6 sm:p-8 lg:p-10 space-y-8">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#E7CA85]">
              {copy.eyebrow}
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-semibold text-[#FAF6EE] mt-1">
              {copy.heading}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {standalone && (
              <div className="inline-flex rounded-xl border border-white/15 bg-[#050507] p-0.5 text-[11px] font-semibold">
                {(['en', 'bn', 'hi'] as RewardsLocale[]).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setActiveLocale(loc)}
                    className={`px-2.5 py-1 rounded-lg uppercase cursor-pointer transition ${
                      activeLocale === loc
                        ? 'bg-[#C6A64F] text-[#050507]'
                        : 'text-[#CFC7B9] hover:text-[#FAF6EE]'
                    }`}
                  >
                    {loc}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              aria-label={soundEnabled ? 'Mute reward chime' : 'Enable subtle reward chime'}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl border border-white/15 bg-[#050507]/80 text-[#E7CA85] hover:border-[#E7CA85] cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-[#9B9388]" />}
            </button>
          </div>
        </div>

        <p className="text-sm text-[#CFC7B9] max-w-3xl leading-relaxed">{copy.subtitle}</p>

        {/* Main 12-column Luxury Coupon Stage + Input Console */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left: Interactive Golden Lucky Coupon Card + Locked Physical Scratch Preview */}
          <div className="lg:col-span-5 space-y-4">
            <div
              className={`relative rounded-2xl border-2 p-5 sm:p-6 transition-all duration-500 motion-reduce:transition-none ${
                isSuccessState
                  ? 'border-emerald-400/70 bg-gradient-to-br from-[#1E2B1E] via-[#0F1215] to-[#231A0B] shadow-[0_0_40px_rgba(198,166,79,0.22)]'
                  : isBusy
                    ? 'border-[#E7CA85] bg-gradient-to-br from-[#2B200F] via-[#100E18] to-[#1D1528]'
                    : 'border-[#C6A64F]/55 bg-gradient-to-br from-[#241B0D] via-[#0D0C14] to-[#1A0D14]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-dashed border-[#C6A64F]/40">
                <div className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[#E7CA85]">
                  <Ticket className="h-3.5 w-3.5" />
                  <span>STARVNT OFFICIAL COUPON</span>
                </div>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#050507]/80 border border-[#C6A64F]/40 text-[#E7CA85]">
                  {isSuccessState
                    ? 'APPLIED'
                    : isBusy
                      ? 'VERIFYING'
                      : uiState === 'ALREADY_APPLIED'
                        ? 'IN WALLET'
                        : 'READY'}
                </span>
              </div>

              <div className="py-5 space-y-2">
                <div className="text-xs text-[#CFC7B9] uppercase tracking-wider">
                  {validatedCoupon?.campaignName || 'STARVNT Welcome Rewards · Kolkata'}
                </div>
                <div className="font-display text-2xl sm:text-3xl font-semibold text-[#FAF6EE]">
                  {validatedCoupon ? validatedCoupon.title : 'Up to 100% OFF Lucky Coupon'}
                </div>
                <div className="font-mono text-sm text-[#E7CA85] tracking-wider">
                  {validatedCoupon?.maskedReference || (codeInput.trim() ? codeInput.trim().slice(0, 24) : 'STARVNT-••••-••••')}
                </div>
                {validatedCoupon && (
                  <div className="pt-1 text-xs font-semibold text-emerald-300">
                    {formatDiscountLabel(validatedCoupon)}
                  </div>
                )}
              </div>

              {/* Scanning beam when validating/applying */}
              {isBusy && (
                <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full w-1/2 bg-gradient-to-r from-[#C6A64F] via-[#E7CA85] to-[#7251B5] animate-pulse" />
                </div>
              )}

              <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-[#BDB5AA]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#E7CA85]" />
                  <span>Server-Verified · Zero Fake Spins</span>
                </span>
                <span className="font-mono text-[#E7CA85]">Madhyamgram</span>
              </div>
            </div>

            {/* Locked Physical Scratch Preview Card */}
            <div className="rounded-2xl border border-[#C6A64F]/30 bg-[#0D0D14]/90 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#E7CA85]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>{copy.scratchLockedTitle}</span>
                </span>
                <span className="text-[10px] font-mono text-[#BDB5AA]">PHYSICAL OFFICE SEAL</span>
              </div>
              <p className="text-xs text-[#CFC7B9] leading-relaxed">{copy.scratchLockedBody}</p>
            </div>
          </div>

          {/* Right: Smart Input, Paste, QR Scanner, Instant Validation & Status Machine */}
          <div className="lg:col-span-7 space-y-5">
            <form onSubmit={(e) => void handleApplySubmit(e)} className="space-y-4">
              <label htmlFor="starvnt-coupon-input" className="block text-xs font-semibold uppercase tracking-wider text-[#E7CA85]">
                Authorized Coupon Code or Claim Reference
              </label>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="starvnt-coupon-input"
                  type="text"
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(e.target.value);
                    setEntryMethod('manual');
                    setUiState(e.target.value.trim() ? 'TYPING' : 'IDLE');
                    setClipboardFeedback(null);
                  }}
                  placeholder={copy.placeholder}
                  autoComplete="off"
                  spellCheck={false}
                  className="flex-1 min-h-[48px] rounded-xl border border-[#C6A64F]/45 bg-[#050507] px-4 py-3 font-mono text-sm uppercase tracking-wider text-[#FAF6EE] placeholder:text-[#7F786E] focus:outline-none focus:border-[#E7CA85]"
                />
                <button
                  type="submit"
                  disabled={isBusy}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C6A64F] px-6 py-3 text-sm font-bold text-[#050507] hover:bg-[#E7CA85] disabled:opacity-60 transition cursor-pointer"
                >
                  {isBusy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  <span>{uiState === 'APPLYING' ? 'Applying...' : copy.applyBtn}</span>
                </button>
              </div>

              {/* Action Helpers: Paste Code, Verify Only, Scan QR */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handlePasteClipboard()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0D0D14] px-3.5 py-2 text-xs font-semibold text-[#FAF6EE] hover:border-[#C6A64F] cursor-pointer"
                >
                  <ClipboardPaste className="h-3.5 w-3.5 text-[#E7CA85]" />
                  <span>{copy.paste}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void openQrScanner()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#C6A64F]/45 bg-[#16120B] px-3.5 py-2 text-xs font-semibold text-[#E7CA85] hover:bg-[#221A0E] cursor-pointer"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>{copy.scanQr}</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy || !codeInput.trim()}
                  onClick={() => void runValidation(codeInput, entryMethod)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0D0D14] px-3.5 py-2 text-xs font-semibold text-[#CFC7B9] hover:text-[#FAF6EE] disabled:opacity-40 cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#E7CA85]" />
                  <span>{copy.validateBtn}</span>
                </button>
              </div>

              {clipboardFeedback && (
                <p className="text-xs text-[#E7CA85]">{clipboardFeedback}</p>
              )}
            </form>

            {/* Live Validation Preview (valid before final Apply click) */}
            {validatedCoupon && !isSuccessState && !isErrorState && uiState !== 'ALREADY_APPLIED' && (
              <div className="rounded-2xl border border-[#C6A64F]/50 bg-[#14110B] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#E7CA85]">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>Authorized Coupon Verified — Click &ldquo;{copy.applyBtn}&rdquo; to Lock to Your Account</span>
                </div>
                <p className="text-xs text-[#D6CFC3]">{statusMessage || validatedCoupon.rewardDescription}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#BDB5AA]">
                  <span>Benefit: <strong className="text-[#FAF6EE]">{formatDiscountLabel(validatedCoupon)}</strong></span>
                  {validatedCoupon.validUntil && (
                    <span>Valid until: <strong className="text-[#FAF6EE]">{new Date(validatedCoupon.validUntil).toLocaleDateString('en-IN')}</strong></span>
                  )}
                  <span>
                    Mode: <strong className="text-[#E7CA85]">{validatedCoupon.officeVerificationRequired ? 'Physical Madhyamgram Office Verification' : 'Verified Digital Record'}</strong>
                  </span>
                </div>
              </div>
            )}

            {/* Public Campaign QR Notice */}
            {uiState === 'PUBLIC_CAMPAIGN_QR' && (
              <div className="rounded-2xl border border-[#7251B5]/60 bg-[#141024] p-4 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="h-4 w-4 text-[#E7CA85] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-[#FAF6EE]">Public Promotional Campaign QR Detected</div>
                    <p className="text-xs text-[#D6CFC3] leading-relaxed">
                      {statusMessage ||
                        'This QR links to the public STARVNT Welcome Rewards campaign. Choose your preferred Lucky Coupon below to receive your personal verifiable coupon pass.'}
                    </p>
                  </div>
                </div>
                {onClaimLuckyCouponClick && (
                  <button
                    type="button"
                    onClick={onClaimLuckyCouponClick}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#C6A64F] px-4 py-2 text-xs font-bold text-[#050507] hover:bg-[#E7CA85] cursor-pointer"
                  >
                    <Gift className="h-3.5 w-3.5" />
                    <span>{copy.claimCta}</span>
                  </button>
                )}
              </div>
            )}

            {/* Already Applied State */}
            {uiState === 'ALREADY_APPLIED' && (
              <div className="rounded-2xl border border-[#E7CA85]/50 bg-[#16130C] p-4 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-[#E7CA85] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-[#E7CA85]">Coupon Already Saved to Your Wallet</div>
                    <p className="text-xs text-[#D6CFC3]">{statusMessage}</p>
                  </div>
                </div>
                {onOpenWallet && (
                  <button
                    type="button"
                    onClick={onOpenWallet}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#C6A64F] px-4 py-2 text-xs font-bold text-[#050507] cursor-pointer"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>Open My Coupon Wallet</span>
                  </button>
                )}
              </div>
            )}

            {/* Honest Error States */}
            {isErrorState && (
              <div
                role="alert"
                className="rounded-2xl border border-rose-500/45 bg-rose-950/30 p-4 flex items-start gap-2.5"
              >
                <AlertCircle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-xs font-bold text-rose-200 uppercase tracking-wider">
                    {uiState.replace(/_/g, ' ')}
                  </div>
                  <p className="text-xs text-rose-100/90 leading-relaxed">{statusMessage}</p>
                </div>
              </div>
            )}

            {/* Success & Office Visit Scheduler State */}
            {isSuccessState && appliedRecord && (
              <div className="rounded-2xl border border-emerald-400/55 bg-emerald-950/25 p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                        Coupon Applied Successfully
                      </div>
                      <h3 className="font-display text-xl font-semibold text-[#FAF6EE] mt-0.5">
                        {appliedRecord.coupon.title}
                      </h3>
                      <p className="text-xs text-[#D6CFC3] mt-1">{statusMessage}</p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] px-2.5 py-1 rounded bg-[#050507] border border-emerald-400/40 text-emerald-200">
                    {appliedRecord.status.replace(/_/g, ' ')}
                  </span>
                </div>

                {/* Official Madhyamgram Office Verification Block */}
                {appliedRecord.coupon.officeVerificationRequired && (
                  <div className="rounded-xl border border-[#C6A64F]/40 bg-[#0A0A0F]/90 p-4 space-y-3">
                    <div className="flex items-start gap-2.5 text-xs">
                      <MapPin className="h-4 w-4 text-[#E7CA85] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-[#FAF6EE]">{OFFICIAL_STARVNT_OFFICE.brandName}</div>
                        <div className="text-[#D6CFC3]">{OFFICIAL_STARVNT_OFFICE.address}</div>
                        <div className="text-[#E7CA85]">Landmark: {OFFICIAL_STARVNT_OFFICE.landmark}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <a
                        href={OFFICIAL_STARVNT_OFFICE.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackOfficeDirectionsClick({ source: 'apply_coupon_success' })}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-950/30 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:border-sky-300"
                      >
                        <Compass className="h-3.5 w-3.5" />
                        <span>Google Maps Directions</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={OFFICIAL_STARVNT_OFFICE.phoneHref}
                        onClick={() => trackCallButtonClicked({ context: 'apply_coupon_success' })}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#C6A64F]/50 bg-[#1B150B] px-3.5 py-2 text-xs font-semibold text-[#E7CA85]"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>Call Only: {OFFICIAL_STARVNT_OFFICE.phoneDisplay}</span>
                      </a>
                    </div>

                    {visitSaved ? (
                      <div className="rounded-lg border border-emerald-400/40 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
                        <Check className="h-4 w-4" />
                        <span>
                          Office visit preference saved for <strong>{visitDate}</strong> ({visitSlot}). Our Madhyamgram desk will verify your coupon in person.
                        </span>
                      </div>
                    ) : (
                      <form onSubmit={(e) => void handleScheduleOfficeVisit(e)} className="grid sm:grid-cols-3 gap-2 pt-1">
                        <input
                          type="text"
                          required
                          value={visitFullName}
                          onChange={(e) => setVisitFullName(e.target.value)}
                          placeholder="Your Full Name"
                          className="min-h-[40px] rounded-lg border border-white/15 bg-[#050507] px-3 text-xs text-[#FAF6EE] placeholder:text-[#7F786E]"
                        />
                        <input
                          type="tel"
                          required
                          value={visitPhone}
                          onChange={(e) => setVisitPhone(e.target.value)}
                          placeholder="Contact Phone (+91...)"
                          className="sm:col-span-2 min-h-[40px] rounded-lg border border-white/15 bg-[#050507] px-3 text-xs text-[#FAF6EE] placeholder:text-[#7F786E]"
                        />
                        <input
                          type="date"
                          required
                          value={visitDate}
                          onChange={(e) => setVisitDate(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-white/15 bg-[#050507] px-3 text-xs text-[#FAF6EE]"
                        />
                        <select
                          value={visitSlot}
                          onChange={(e) => setVisitSlot(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-white/15 bg-[#050507] px-3 text-xs text-[#FAF6EE]"
                        >
                          <option value="11:00 AM – 01:00 PM">11:00 AM – 01:00 PM</option>
                          <option value="01:00 PM – 03:00 PM">01:00 PM – 03:00 PM</option>
                          <option value="03:00 PM – 05:00 PM">03:00 PM – 05:00 PM</option>
                          <option value="05:00 PM – 07:00 PM">05:00 PM – 07:00 PM</option>
                        </select>
                        <button
                          type="submit"
                          disabled={visitBusy}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C6A64F] px-3 text-xs font-bold text-[#050507] hover:bg-[#E7CA85] cursor-pointer"
                        >
                          <Calendar className="h-3.5 w-3.5" />
                          <span>{visitBusy ? 'Saving...' : 'Schedule Visit'}</span>
                        </button>
                        <input
                          type="text"
                          value={visitNotes}
                          onChange={(e) => setVisitNotes(e.target.value)}
                          placeholder="Optional note (e.g. Wedding decor & photography inquiry)"
                          className="sm:col-span-3 min-h-[38px] rounded-lg border border-white/15 bg-[#050507] px-3 text-xs text-[#FAF6EE] placeholder:text-[#7F786E]"
                        />
                      </form>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {onOpenWallet && (
                    <button
                      type="button"
                      onClick={onOpenWallet}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#C6A64F] px-4 py-2 text-xs font-bold text-[#050507] hover:bg-[#E7CA85] cursor-pointer"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      <span>View in My Coupon Wallet</span>
                    </button>
                  )}
                  {onContinueToFreeInvitation && (
                    <button
                      type="button"
                      onClick={() => {
                        trackContinueToFreeInvitation({ source: 'apply_coupon_success', claimed_coupon: true });
                        onContinueToFreeInvitation();
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-[#FAF6EE] hover:border-[#E7CA85] cursor-pointer"
                    >
                      <span>Create My 100% Free Invitation</span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#E7CA85]" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Don't Have a Coupon Yet? Banner */}
            <div className="rounded-2xl border border-[#C6A64F]/30 bg-[#0D0D14] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#E7CA85]">
                  {copy.noCouponTitle}
                </div>
                <p className="text-xs text-[#CFC7B9] leading-relaxed">{copy.noCouponBody}</p>
              </div>
              {onClaimLuckyCouponClick && (
                <button
                  type="button"
                  onClick={onClaimLuckyCouponClick}
                  className="shrink-0 min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E7CA85] bg-[#1E170B] px-4 py-2 text-xs font-bold text-[#E7CA85] hover:bg-[#C6A64F] hover:text-[#050507] transition cursor-pointer"
                >
                  <Gift className="h-4 w-4" />
                  <span>{copy.claimCta}</span>
                </button>
              )}
            </div>

            {/* Free Invitation Independence Note */}
            <p className="text-[11px] text-[#9E968A] flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span>{copy.freeInviteNote}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Secure QR Scanner Modal */}
      {qrModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Scan STARVNT Coupon QR Code"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#C6A64F]/50 bg-[#0D0D14] text-[#FAF6EE] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-[#E7CA85]" />
                <h3 className="font-display text-lg font-semibold">Scan Coupon QR Code</h3>
              </div>
              <button
                type="button"
                onClick={closeQrScanner}
                aria-label="Close QR scanner"
                className="p-1.5 rounded-lg border border-white/15 text-[#CFC7B9] hover:text-[#FAF6EE] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#C6A64F]/40 bg-[#050507] flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`h-full w-full object-cover ${cameraStatus === 'active' ? 'block' : 'hidden'}`}
              />
              {cameraStatus !== 'active' && (
                <div className="p-6 text-center space-y-2">
                  <Camera className="h-8 w-8 text-[#E7CA85] mx-auto" />
                  <p className="text-xs text-[#CFC7B9]">
                    {cameraStatus === 'starting'
                      ? 'Requesting camera permission...'
                      : 'Camera preview unavailable. Use QR image upload or manual code below.'}
                  </p>
                </div>
              )}
              {cameraStatus === 'active' && (
                <div className="pointer-events-none absolute inset-6 border-2 border-[#E7CA85]/70 rounded-xl" />
              )}
            </div>

            {qrError && (
              <p className="text-xs text-amber-200 bg-amber-950/40 border border-amber-400/30 rounded-lg px-3 py-2">
                {qrError}
              </p>
            )}

            <div className="space-y-3">
              <label className="min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#C6A64F]/45 bg-[#16120B] px-4 py-2 text-xs font-semibold text-[#E7CA85] hover:bg-[#221A0E] cursor-pointer">
                <Upload className="h-4 w-4" />
                <span>Upload QR Screenshot / Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleQrImageUpload(e)}
                  className="hidden"
                />
              </label>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualQrText}
                  onChange={(e) => setManualQrText(e.target.value)}
                  placeholder="Or paste QR payload / coupon code"
                  className="flex-1 min-h-[40px] rounded-xl border border-white/15 bg-[#050507] px-3 text-xs font-mono text-[#FAF6EE]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!manualQrText.trim()) return;
                    closeQrScanner();
                    handleDecodedQrValue(manualQrText, 'qr_scan');
                  }}
                  className="min-h-[40px] rounded-xl bg-[#C6A64F] px-4 text-xs font-bold text-[#050507] cursor-pointer"
                >
                  Use
                </button>
              </div>
            </div>

            <p className="text-[11px] text-[#9E968A]">
              Scanning verifies your code safely on STARVNT servers and never auto-redeems or opens external URLs.
            </p>
          </div>
        </div>
      )}
    </section>
  );

  if (!standalone) {
    return cardBody;
  }

  return (
    <div className="min-h-screen bg-[#050507] text-[#FAF6EE] py-8 sm:py-12 px-4 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToWelcome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E7CA85] hover:text-[#FAF6EE] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to STARVNT Welcome Rewards</span>
          </button>

          <div className="flex flex-wrap gap-2">
            {onOpenWallet && (
              <button
                type="button"
                onClick={onOpenWallet}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#C6A64F]/45 px-3.5 py-2 text-xs font-semibold text-[#E7CA85] hover:bg-[#19140B] cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span>My Coupon Wallet</span>
              </button>
            )}
            {onContinueToFreeInvitation && (
              <button
                type="button"
                onClick={() => {
                  trackContinueToFreeInvitation({ source: 'apply_coupon_header' });
                  onContinueToFreeInvitation();
                }}
                className="min-h-[38px] rounded-xl bg-[#C6A64F] px-4 py-2 text-xs font-bold text-[#050507] hover:bg-[#E7CA85] cursor-pointer"
              >
                Create Free Invitation (₹0)
              </button>
            )}
          </div>
        </div>

        {cardBody}
      </div>
    </div>
  );
}
