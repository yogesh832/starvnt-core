import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Download,
  Hotel,
  MapPin,
  Printer,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
  Utensils,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { trackRSVP } from '../../analytics/analytics';

interface PublicGuestRsvpViewProps {
  slug: string;
  guestToken: string;
}

interface PublicFunctionItem {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  venueName: string;
  venueAddress: string;
  dressCode: string;
  rsvpDeadlineUtc: string | null;
}

interface MemberDraft {
  displayName: string;
  foodPreference: string;
  allergies: string[];
  dietaryNotes: string;
  isChild: boolean;
  accommodationRequired: boolean;
  transportRequired: boolean;
}

interface GuestPassDto {
  passReference: string;
  allowedCount: number;
  checkedInCount: number;
  status: string;
  passType: string;
  qrSvg: string | null;
}

interface PublicRsvpPayload {
  event: {
    id: string;
    slug: string;
    title: string;
    subtitle: string;
    categoryKey: string;
    themeKey: string;
    venueName: string;
    city: string;
    eventStartUtc: string;
    defaultLocale: string;
  };
  guest: {
    displayName: string;
    maxAllowedGuests: number;
    preferredLanguage: string;
    rsvpStatus: 'PENDING' | 'ATTENDING' | 'DECLINED' | 'MAYBE';
    confirmedPartySize: number;
    tentativePartySize: number;
    rsvpMessage: string;
    rsvpUpdatedAt: string | null;
    vipTier: string;
    members: MemberDraft[];
    functionAttendances: Array<{ scheduleItemId: string; confirmedCount: number; tentativeCount: number }>;
  };
  functions: PublicFunctionItem[];
  guestPass: GuestPassDto | null;
}

const ALLERGY_OPTIONS = [
  'NUT_ALLERGY',
  'DAIRY_FREE',
  'GLUTEN_FREE',
  'SHELLFISH_ALLERGY',
  'DIABETIC_FRIENDLY',
];

const COPY = {
  en: {
    eyebrow: 'PERSONALIZED INVITATION & RSVP',
    invitedAs: 'Warmly Invited',
    allowedSeats: 'Reserved Seats for Your Party',
    attending: 'Joyfully Attending',
    maybe: 'Tentative / Maybe',
    declined: 'Regretfully Declining',
    guestCount: 'How many guests will attend?',
    functionTitle: 'Select Functions You Will Attend',
    memberTitle: 'Meal Preferences & Optional Logistics (Per Guest)',
    messageLabel: 'Blessings or Note for the Host',
    submit: 'Confirm My RSVP',
    update: 'Update My RSVP',
    passHeading: 'Your Digital GuestPass QR',
  },
  bn: {
    eyebrow: 'ব্যক্তিগত নিমন্ত্রণপত্র ও RSVP',
    invitedAs: 'সাদর আমন্ত্রণ',
    allowedSeats: 'আপনার পরিবারের জন্য সংরক্ষিত আসন',
    attending: 'আনন্দের সাথে উপস্থিত থাকব',
    maybe: 'সম্ভবত উপস্থিত থাকব',
    declined: 'উপস্থিত থাকতে পারছি না',
    guestCount: 'মোট কতজন উপস্থিত থাকবেন?',
    functionTitle: 'কোন অনুষ্ঠানগুলোতে যোগ দেবেন?',
    memberTitle: 'খাবারের পছন্দ ও থাকা/যাতায়াতের তথ্য',
    messageLabel: 'শুভেচ্ছা বার্তা',
    submit: 'আমার RSVP নিশ্চিত করুন',
    update: 'RSVP পরিবর্তন করুন',
    passHeading: 'আপনার ডিজিটাল গেস্টপাস QR',
  },
  hi: {
    eyebrow: 'व्यक्तिगत निमंत्रण एवं RSVP',
    invitedAs: 'सादर आमंत्रित',
    allowedSeats: 'आपके परिवार के लिए आरक्षित सीटें',
    attending: 'सपरिवार पधारेंगे',
    maybe: 'संभवतः पधारेंगे',
    declined: 'उपस्थित नहीं हो पाएंगे',
    guestCount: 'कुल कितने अतिथि पधारेंगे?',
    functionTitle: 'किन कार्यक्रमों में शामिल होंगे?',
    memberTitle: 'भोजन की पसंद और आवास/यातायात विवरण',
    messageLabel: 'मेज़बान के लिए शुभकामना संदेश',
    submit: 'मेरा RSVP कन्फर्म करें',
    update: 'RSVP अपडेट करें',
    passHeading: 'आपका डिजिटल गेस्टपास QR',
  },
} as const;

export function PublicGuestRsvpView({ guestToken }: PublicGuestRsvpViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicRsvpPayload | null>(null);
  const [locale, setLocale] = useState<'en' | 'bn' | 'hi'>('en');

  const [rsvpStatus, setRsvpStatus] = useState<'ATTENDING' | 'MAYBE' | 'DECLINED'>('ATTENDING');
  const [partySize, setPartySize] = useState(1);
  const [functionCounts, setFunctionCounts] = useState<Record<string, number>>({});
  const [members, setMembers] = useState<MemberDraft[]>([]);
  const [rsvpMessage, setRsvpMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [guestPass, setGuestPass] = useState<GuestPassDto | null>(null);

  const loadInvite = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await apiRequest<PublicRsvpPayload>(`/api/public/rsvp/${encodeURIComponent(guestToken)}`);
    if (!res.ok || !res.data) {
      setError(res.error?.message || 'This personalized invitation link is invalid or has been revoked.');
      setLoading(false);
      return;
    }

    const payload = res.data;
    setData(payload);
    setGuestPass(payload.guestPass);
    const prefLang = payload.guest.preferredLanguage;
    if (prefLang === 'bn' || prefLang === 'hi' || prefLang === 'en') setLocale(prefLang);

    const initStatus =
      payload.guest.rsvpStatus === 'DECLINED'
        ? 'DECLINED'
        : payload.guest.rsvpStatus === 'MAYBE'
          ? 'MAYBE'
          : 'ATTENDING';
    setRsvpStatus(initStatus);

    const initCount =
      initStatus === 'ATTENDING'
        ? Math.max(1, payload.guest.confirmedPartySize || Math.min(2, payload.guest.maxAllowedGuests))
        : initStatus === 'MAYBE'
          ? Math.max(1, payload.guest.tentativePartySize || 1)
          : 0;
    setPartySize(Math.min(payload.guest.maxAllowedGuests, initCount));
    setRsvpMessage(payload.guest.rsvpMessage || '');

    const fnMap: Record<string, number> = {};
    for (const fn of payload.functions) {
      const existing = payload.guest.functionAttendances.find((a) => a.scheduleItemId === fn.id);
      if (existing) {
        fnMap[fn.id] = initStatus === 'MAYBE' ? existing.tentativeCount : existing.confirmedCount;
      } else {
        fnMap[fn.id] = Math.min(payload.guest.maxAllowedGuests, initCount);
      }
    }
    setFunctionCounts(fnMap);

    if (payload.guest.members.length > 0) {
      setMembers(payload.guest.members);
    } else {
      const defaults: MemberDraft[] = Array.from({ length: Math.max(1, initCount) }).map((_, idx) => ({
        displayName: idx === 0 ? payload.guest.displayName : `${payload.guest.displayName} Guest ${idx + 1}`,
        foodPreference: 'UNSPECIFIED',
        allergies: [],
        dietaryNotes: '',
        isChild: false,
        accommodationRequired: false,
        transportRequired: false,
      }));
      setMembers(defaults);
    }

    setLoading(false);
  }, [guestToken]);

  useEffect(() => {
    void loadInvite();
  }, [loadInvite]);

  function handlePartySizeChange(nextCount: number) {
    if (!data) return;
    const clamped = Math.max(1, Math.min(data.guest.maxAllowedGuests, nextCount));
    setPartySize(clamped);

    setFunctionCounts((prev) => {
      const next: Record<string, number> = {};
      for (const fn of data.functions) {
        const cur = prev[fn.id] ?? clamped;
        next[fn.id] = Math.min(clamped, cur > 0 ? Math.min(clamped, cur) : clamped);
      }
      return next;
    });

    setMembers((prev) => {
      const copyList = [...prev];
      while (copyList.length < clamped) {
        copyList.push({
          displayName: `${data.guest.displayName} Guest ${copyList.length + 1}`,
          foodPreference: 'UNSPECIFIED',
          allergies: [],
          dietaryNotes: '',
          isChild: false,
          accommodationRequired: false,
          transportRequired: false,
        });
      }
      return copyList.slice(0, clamped);
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!data || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setSavedSuccess(false);

    const payloadBody = {
      rsvpStatus,
      confirmedPartySize: rsvpStatus === 'ATTENDING' ? partySize : 0,
      tentativePartySize: rsvpStatus === 'MAYBE' ? partySize : 0,
      rsvpMessage,
      functionCounts:
        rsvpStatus === 'DECLINED'
          ? {}
          : Object.fromEntries(
              data.functions.map((fn) => [fn.id, Math.min(partySize, Math.max(0, functionCounts[fn.id] ?? partySize))]),
            ),
      members: rsvpStatus === 'DECLINED' ? [] : members.slice(0, partySize),
    };

    const res = await apiRequest<{
      rsvpStatus: string;
      confirmedPartySize: number;
      guestPass: GuestPassDto | null;
    }>(`/api/public/rsvp/${encodeURIComponent(guestToken)}`, {
      method: 'POST',
      body: payloadBody,
    });

    setSubmitting(false);
    if (!res.ok || !res.data) {
      setSubmitError(res.error?.message || 'Unable to save RSVP. Please verify your guest count and try again.');
      return;
    }

    setGuestPass(res.data.guestPass);
    setSavedSuccess(true);
    trackRSVP({
      event_category: data.event.categoryKey,
      locale,
      rsvp_mode: 'personalized_guest_link',
      attending: rsvpStatus === 'ATTENDING',
    });
  }

  function downloadPassSvg() {
    if (!guestPass?.qrSvg) return;
    const blob = new Blob([guestPass.qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${guestPass.passReference}-starvnt-guestpass.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const t = COPY[locale];

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050507] text-[#FAF6EE] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <Sparkles className="h-7 w-7 text-[#E7CA85] mx-auto animate-pulse" />
          <p className="text-sm text-[#CFC7B9]">Opening your personalized STARVNT invitation...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#050507] text-[#FAF6EE] flex items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-rose-500/40 bg-[#0D0D14] p-7 text-center space-y-3">
          <AlertCircle className="h-9 w-9 text-rose-400 mx-auto" />
          <h1 className="font-display text-2xl font-semibold">Invitation Link Unavailable</h1>
          <p className="text-xs text-[#CFC7B9] leading-relaxed">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050507] text-[#FAF6EE] py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Language Toggle + Event Hero Banner */}
        <div className="rounded-3xl border border-[#C6A64F]/45 bg-gradient-to-br from-[#1C160C] via-[#0D0D14] to-[#130E1D] p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#E7CA85]">
              {t.eyebrow}
            </span>
            <div className="inline-flex rounded-xl border border-white/15 bg-[#050507] p-0.5 text-[11px] font-semibold">
              {(['en', 'bn', 'hi'] as const).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocale(loc)}
                  className={`px-2.5 py-1 rounded-lg uppercase cursor-pointer ${
                    locale === loc ? 'bg-[#C6A64F] text-[#050507]' : 'text-[#CFC7B9]'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#FAF6EE]">
              {data.event.title}
            </h1>
            {data.event.subtitle && <p className="text-sm text-[#D6CFC3]">{data.event.subtitle}</p>}
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-[#CFC7B9] pt-1">
            {data.event.eventStartUtc && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#E7CA85]" />
                <span>{new Date(data.event.eventStartUtc).toLocaleDateString('en-IN', { dateStyle: 'long' })}</span>
              </span>
            )}
            {(data.event.venueName || data.event.city) && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#E7CA85]" />
                <span>{[data.event.venueName, data.event.city].filter(Boolean).join(', ')}</span>
              </span>
            )}
          </div>

          <div className="rounded-2xl border border-[#C6A64F]/35 bg-[#050507]/80 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E7CA85]">{t.invitedAs}</div>
              <div className="font-display text-2xl font-semibold text-[#FAF6EE]">{data.guest.displayName}</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#BDB5AA]">{t.allowedSeats}</div>
              <div className="font-mono text-lg font-bold text-[#E7CA85]">
                Up to {data.guest.maxAllowedGuests} Guest(s)
              </div>
            </div>
          </div>
        </div>

        {/* Digital GuestPass QR Card (shown when confirmed) */}
        {guestPass && (
          <div className="rounded-3xl border-2 border-[#C6A64F]/60 bg-gradient-to-br from-[#20190C] via-[#0D0D14] to-[#0A0A0F] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#C6A64F]/40 pb-3">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-[#E7CA85]" />
                <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">{t.passHeading}</h2>
              </div>
              <span className="font-mono text-xs px-2.5 py-1 rounded bg-[#050507] border border-[#E7CA85]/45 text-[#E7CA85]">
                {guestPass.passReference} · {guestPass.checkedInCount}/{guestPass.allowedCount} Checked In
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-6">
              {guestPass.qrSvg && (
                <div
                  className="w-44 h-44 rounded-2xl bg-[#FAF6EE] p-2 shrink-0 overflow-hidden"
                  dangerouslySetInnerHTML={{ __html: guestPass.qrSvg }}
                />
              )}
              <div className="space-y-3 text-xs text-[#D6CFC3]">
                <p>
                  Show this signed Digital GuestPass at the event welcome desk. Your pass supports partial family arrivals
                  (up to <strong>{guestPass.allowedCount}</strong> confirmed guest(s)) and contains zero personal contact details.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={downloadPassSvg}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#C6A64F] px-4 py-2 text-xs font-bold text-[#050507] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download QR Pass</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-[#FAF6EE] cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print Pass</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Interactive RSVP Form */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-3xl border border-white/12 bg-[#0D0D14] p-6 sm:p-8 space-y-6"
        >
          {/* Status Selector */}
          <div className="grid sm:grid-cols-3 gap-2.5">
            {(
              [
                { key: 'ATTENDING', label: t.attending },
                { key: 'MAYBE', label: t.maybe },
                { key: 'DECLINED', label: t.declined },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setRsvpStatus(opt.key)}
                className={`min-h-[48px] rounded-xl border px-4 py-3 text-xs font-bold transition cursor-pointer ${
                  rsvpStatus === opt.key
                    ? 'border-[#E7CA85] bg-[#C6A64F] text-[#050507]'
                    : 'border-white/15 bg-[#050507] text-[#D6CFC3] hover:border-[#C6A64F]/60'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {rsvpStatus !== 'DECLINED' && (
            <>
              {/* Party Size Stepper (strictly bounded 1..maxAllowedGuests) */}
              <div className="rounded-2xl border border-white/10 bg-[#050507] p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <Users className="h-5 w-5 text-[#E7CA85]" />
                  <div>
                    <div className="text-xs font-semibold text-[#FAF6EE]">{t.guestCount}</div>
                    <div className="text-[11px] text-[#9E968A]">
                      Host limit: maximum {data.guest.maxAllowedGuests} guest(s)
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={partySize <= 1}
                    onClick={() => handlePartySizeChange(partySize - 1)}
                    className="h-9 w-9 rounded-lg border border-white/20 text-base font-bold text-[#FAF6EE] disabled:opacity-30 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="w-10 text-center font-mono text-lg font-bold text-[#E7CA85]">{partySize}</span>
                  <button
                    type="button"
                    disabled={partySize >= data.guest.maxAllowedGuests}
                    onClick={() => handlePartySizeChange(partySize + 1)}
                    className="h-9 w-9 rounded-lg border border-white/20 text-base font-bold text-[#FAF6EE] disabled:opacity-30 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Per-Function Attendance Selection */}
              {data.functions.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-[#E7CA85]">{t.functionTitle}</h3>
                  <div className="space-y-2.5">
                    {data.functions.map((fn) => {
                      const val = functionCounts[fn.id] ?? partySize;
                      return (
                        <div
                          key={fn.id}
                          className="rounded-xl border border-white/10 bg-[#050507] p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-semibold text-[#FAF6EE]">{fn.title}</div>
                            <div className="text-[11px] text-[#9E968A]">
                              {new Date(fn.startsAt).toLocaleString('en-IN', {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                              {fn.venueName ? ` · ${fn.venueName}` : ''}
                              {fn.dressCode ? ` · Dress: ${fn.dressCode}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-[#BDB5AA]">Guests:</span>
                            <select
                              value={Math.min(partySize, val)}
                              onChange={(e) =>
                                setFunctionCounts((prev) => ({ ...prev, [fn.id]: Number(e.target.value) }))
                              }
                              className="rounded-lg border border-[#C6A64F]/45 bg-[#0D0D14] px-3 py-1.5 font-mono text-[#E7CA85]"
                            >
                              {Array.from({ length: partySize + 1 }).map((_, n) => (
                                <option key={n} value={n}>
                                  {n === 0 ? 'Not attending' : `${n} guest(s)`}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Per-Guest Food Preferences, Allergies & Optional Stay/Transport */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#E7CA85]">
                  <Utensils className="h-4 w-4" />
                  <span>{t.memberTitle}</span>
                </div>
                <div className="space-y-3">
                  {members.slice(0, partySize).map((m, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-white/10 bg-[#050507] p-4 space-y-3 text-xs"
                    >
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] uppercase text-[#9E968A] mb-1">
                            Guest #{idx + 1} Name
                          </label>
                          <input
                            type="text"
                            value={m.displayName}
                            onChange={(e) =>
                              setMembers((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, displayName: e.target.value } : row)),
                              )
                            }
                            className="w-full rounded-lg border border-white/15 bg-[#0D0D14] px-3 py-2 text-[#FAF6EE]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase text-[#9E968A] mb-1">
                            Primary Food Preference
                          </label>
                          <select
                            value={m.foodPreference}
                            onChange={(e) =>
                              setMembers((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, foodPreference: e.target.value } : row)),
                              )
                            }
                            className="w-full rounded-lg border border-white/15 bg-[#0D0D14] px-3 py-2 text-[#FAF6EE]"
                          >
                            <option value="UNSPECIFIED">Prefer not to specify / Any</option>
                            <option value="VEG">Vegetarian</option>
                            <option value="NON_VEG">Non-Vegetarian</option>
                            <option value="JAIN">Jain (No Onion/Garlic)</option>
                            <option value="VEGAN">Vegan</option>
                            <option value="EGG_FREE">Egg-Free</option>
                            <option value="HALAL">Halal</option>
                            <option value="OTHER">Other Special Diet</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {ALLERGY_OPTIONS.map((al) => {
                          const active = m.allergies.includes(al);
                          return (
                            <button
                              key={al}
                              type="button"
                              onClick={() =>
                                setMembers((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          allergies: active
                                            ? row.allergies.filter((x) => x !== al)
                                            : [...row.allergies, al],
                                        }
                                      : row,
                                  ),
                                )
                              }
                              className={`rounded-lg px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${
                                active
                                  ? 'bg-amber-500/25 border border-amber-400 text-amber-200'
                                  : 'border border-white/15 text-[#9E968A]'
                              }`}
                            >
                              {al.replace(/_/g, ' ')}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap gap-4 pt-1 text-[11px] text-[#CFC7B9]">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={m.isChild}
                            onChange={(e) =>
                              setMembers((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, isChild: e.target.checked } : row)),
                              )
                            }
                          />
                          <span>Child Meal</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={m.accommodationRequired}
                            onChange={(e) =>
                              setMembers((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, accommodationRequired: e.target.checked } : row,
                                ),
                              )
                            }
                          />
                          <Hotel className="h-3.5 w-3.5 text-[#E7CA85]" />
                          <span>Need Hotel Stay</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={m.transportRequired}
                            onChange={(e) =>
                              setMembers((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, transportRequired: e.target.checked } : row,
                                ),
                              )
                            }
                          />
                          <Car className="h-3.5 w-3.5 text-[#E7CA85]" />
                          <span>Need Pickup / Transport</span>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Blessing / Host Note */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#E7CA85]">{t.messageLabel}</label>
            <textarea
              rows={2}
              value={rsvpMessage}
              onChange={(e) => setRsvpMessage(e.target.value)}
              placeholder="Write a warm note or arrival detail for the host..."
              className="w-full rounded-xl border border-white/15 bg-[#050507] px-3.5 py-2.5 text-xs text-[#FAF6EE]"
            />
          </div>

          {submitError && (
            <div className="rounded-xl border border-rose-500/45 bg-rose-950/30 p-3 text-xs text-rose-200">
              {submitError}
            </div>
          )}

          {savedSuccess && (
            <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/30 p-3 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Your RSVP has been saved securely. You may update your response anytime using this link.</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C6A64F] px-6 py-3 text-sm font-bold text-[#050507] hover:bg-[#E7CA85] disabled:opacity-50 cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>{submitting ? 'Saving RSVP...' : data.guest.rsvpUpdatedAt ? t.update : t.submit}</span>
          </button>

          <p className="text-[11px] text-center text-[#9E968A] flex items-center justify-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>Powered by STARVNT Guest Intelligence · Private guest details are never shared with advertisers.</span>
          </p>
        </form>
      </div>
    </div>
  );
}
