import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../../components/Icon.jsx';
import { EVENT_STATUS_LABEL, budgetText, formatDate } from './format.js';

// Categorical palette for charts (purple family + distinct accents).
export const CHART_COLORS = ['#5a4bd1', '#22c55e', '#f59e0b', '#ec4899', '#06b6d4', '#9b6dff', '#ef4444', '#84cc16'];

/** Donut chart from [{ label, value }]; zero/empty values are skipped. */
export function Donut({ data, size = 140, center }) {
  const rows = data.filter((d) => d.value > 0);
  const total = rows.reduce((s, d) => s + d.value, 0);
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" className="text-gray-100 dark:text-gray-800" strokeWidth="12" />
        {total > 0 &&
          rows.map((d, i) => {
            const len = (d.value / total) * c;
            const el = (
              <circle key={d.label} cx="50" cy="50" r={r} fill="none" stroke={d.color || CHART_COLORS[i % CHART_COLORS.length]} strokeWidth="12" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} />
            );
            offset += len;
            return el;
          })}
      </svg>
      {center && <div className="absolute inset-0 grid place-items-center text-center px-3">{center}</div>}
    </div>
  );
}

const STATUS_TONE = {
  draft: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400',
  planning: 'bg-primary-soft dark:bg-primary/20 text-primary dark:text-[#a5b4fc]',
  booked: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400',
  in_progress: 'bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400',
  completed: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300',
  cancelled: 'bg-gray-100 dark:bg-gray-800 text-muted dark:text-slate-400',
};

export function EventStatusPill({ status }) {
  return (
    <span className={`text-[9px] font-bold uppercase tracking-wide rounded-full px-2 py-0.5 whitespace-nowrap ${STATUS_TONE[status] || STATUS_TONE.planning}`}>
      {EVENT_STATUS_LABEL[status] || status}
    </span>
  );
}

export function ProgressBar({ percent }) {
  return (
    <div className="h-1.5 rounded-full bg-lavender dark:bg-gray-800 overflow-hidden">
      <div className="h-full bg-gradient-to-r from-primary to-[#9b6dff] rounded-full" style={{ width: `${percent || 0}%` }} />
    </div>
  );
}

/** Facts line: only what is actually known. */
export function EventMeta({ event }) {
  const parts = [
    event.eventDate && ['calendar', formatDate(event.eventDate)],
    (event.locationLabel || event.city) && ['vendors', event.locationLabel || event.city],
    event.guestCount && ['customers', `${event.guestCount} guests`],
    budgetText(event) && ['wallet', budgetText(event)],
  ].filter(Boolean);
  if (!parts.length) return <div className="text-[11px] text-muted dark:text-slate-400">Details not added yet</div>;
  return (
    <div className="text-[11px] text-muted dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
      {parts.map(([icon, text]) => (
        <span key={icon} className="inline-flex items-center gap-1"><Icon name={icon} size={11} /> {text}</span>
      ))}
    </div>
  );
}

export function EventCard({ event, actions }) {
  return (
    <div className="min-w-0 space-y-2">
    <Link to={`/customer/events/${event.id}`} className="block bg-white dark:bg-[#161926] rounded-2xl shadow-sm p-4 hover:shadow-md transition border border-gray-100 dark:border-gray-800">
      <div className="flex items-center justify-between gap-2">
        <div className="font-bold text-navy dark:text-white truncate">{event.title || event.eventTypeLabel || 'Event'}</div>
        <EventStatusPill status={event.status} />
      </div>
      <div className="mt-1"><EventMeta event={event} /></div>
      {!['draft', 'completed', 'cancelled'].includes(event.status) && (
        <>
          <div className="mt-3"><ProgressBar percent={event.progressPercent} /></div>
          <div className="text-[10px] text-muted dark:text-slate-400 mt-1.5">
            {event.essentialsHandled} of {event.essentialsTotal} essentials handled
          </div>
        </>
      )}
    </Link>
    {actions && <div className="flex flex-wrap justify-end gap-2">{actions}</div>}
    </div>
  );
}

/** Ask box: typing here opens Aura+ with the text. */
export function AskBox({ placeholder = 'Tell us what you want to arrange…', chips = [], eventId }) {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const go = (t) => {
    const q = t.trim();
    if (!q) return;
    const p = new URLSearchParams({ ask: q });
    if (eventId) p.set('event', eventId);
    navigate(`/customer/aura?${p.toString()}`);
  };
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(text);
        }}
        className="flex items-center gap-2 bg-white/95 dark:bg-[#161926]/90 backdrop-blur rounded-2xl shadow-md px-4 py-2.5 border border-white/40 dark:border-gray-700/60 transition"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          className="flex-1 outline-none text-sm bg-transparent text-navy dark:text-white placeholder:text-muted/70 dark:placeholder:text-slate-400 font-medium"
        />
        <button className="w-9 h-9 grid place-items-center rounded-xl bg-primary text-white hover:bg-primary-dark transition shadow-sm shrink-0" aria-label="Ask Aura+">
          <Icon name="send" size={14} />
        </button>
      </form>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-3">
          {chips.map((c) => (
            <button
              key={c}
              onClick={() => go(c)}
              className="text-xs bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 text-navy dark:text-white border border-white/30 dark:border-white/15 backdrop-blur rounded-full px-3.5 py-1.5 transition font-semibold shadow-xs"
            >
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="bg-white dark:bg-[#161926] rounded-2xl shadow-sm p-6 text-center border border-gray-100 dark:border-gray-800">
      <div className="w-11 h-11 mx-auto rounded-2xl bg-primary-soft dark:bg-primary/20 text-primary dark:text-[#a5b4fc] grid place-items-center"><Icon name="events" size={18} /></div>
      <div className="mt-3 font-extrabold text-navy dark:text-white">{title}</div>
      {children && <p className="text-xs text-muted dark:text-slate-400 mt-1 leading-relaxed">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const CATEGORY_ICON = {
  venue: 'vendors', catering: 'services', photography: 'camera', decor: 'star', makeup: 'profile', sound: 'play',
  ceremony: 'events', transport: 'truck', accommodation: 'vendors', hospitality: 'customers', invitation: 'documents',
  corporate_production: 'bolt', anchor: 'mic', entertainment: 'play', photo_booth: 'camera', special_effects: 'bolt', live_streaming: 'video', cake: 'star',
};
export const categoryIcon = (c) => CATEGORY_ICON[c] || 'services';

export function ProgressRing({ percent = 0, size = 88, label = 'Planning complete' }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
        <defs>
          <linearGradient id="custRingGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#5a4bd1" />
            <stop offset="100%" stopColor="#9b6dff" />
          </linearGradient>
        </defs>
        <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" className="text-gray-100 dark:text-gray-800" strokeWidth="8" />
        <circle cx="40" cy="40" r={r} fill="none" stroke="url(#custRingGrad)" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, percent) / 100)} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="text-lg font-extrabold text-navy dark:text-white leading-none">{percent}%</div>
          <div className="text-[8px] text-muted dark:text-slate-400 leading-tight mt-0.5 px-2">{label}</div>
        </div>
      </div>
    </div>
  );
}

/** Planning → Vendors → Booking → Payment → Execution → Completed. */
export function StepTracker({ steps = [] }) {
  return (
    <ol className="flex items-start">
      {steps.map((s, i) => (
        <li key={s.key} className="flex-1 flex flex-col items-center text-center relative min-w-0">
          {i > 0 && <span className={`customer-step-line absolute top-3 right-1/2 w-full h-0.5 ${s.state === 'upcoming' ? 'bg-gray-200 dark:bg-gray-700' : 'bg-primary'}`} />}
          <span
            className={`customer-step-dot relative z-10 w-6 h-6 rounded-full grid place-items-center text-[10px] font-bold transition ${
              s.state === 'done' ? 'bg-primary text-white shadow-xs' : s.state === 'current' ? 'bg-white dark:bg-[#161926] border-2 border-primary text-primary shadow-xs' : 'bg-gray-100 dark:bg-gray-800 text-muted dark:text-slate-400'
            }`}
          >
            {s.state === 'done' ? <Icon name="check" size={11} /> : i + 1}
          </span>
          <span className={`customer-step-label text-[9px] sm:text-[10px] mt-1 font-semibold truncate max-w-full ${s.state === 'upcoming' ? 'text-muted dark:text-slate-400' : 'text-navy dark:text-white'}`}>{s.label}</span>
          {s.detail && <span className="text-[9px] font-bold text-primary dark:text-[#a5b4fc] leading-tight mt-0.5 truncate max-w-full">{s.detail}</span>}
        </li>
      ))}
    </ol>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-1 bg-white dark:bg-[#161926] border border-gray-100 dark:border-gray-800/80 rounded-2xl p-1 shadow-xs overflow-x-auto">
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${value === t.key ? 'bg-primary text-white' : 'text-muted dark:text-slate-400 hover:text-navy dark:hover:text-white'}`}
        >
          {t.label}
          {t.count != null && <span className={`ml-1.5 ${value === t.key ? 'text-white/80' : 'text-muted/70 dark:text-slate-400'}`}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function BackLink({ to, children }) {
  return <Link to={to} className="text-xs font-bold text-muted dark:text-slate-400 hover:text-primary dark:hover:text-primary">← {children}</Link>;
}

const AVAIL = {
  unconfirmed: ['Calendar clear - send enquiry', 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-100/50 dark:border-emerald-800/40'],
  requires_vendor_confirmation: ['Needs vendor confirmation', 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-100/50 dark:border-amber-800/40'],
  blocked: ['Not available on your date', 'bg-red-50 dark:bg-red-950/40 text-red-500 dark:text-red-400 border border-red-100/50 dark:border-red-800/40'],
  booked: ['Already booked on your date', 'bg-red-50 dark:bg-red-950/40 text-red-500 dark:text-red-400 border border-red-100/50 dark:border-red-800/40'],
  available: ['Available on your date', 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-100/50 dark:border-emerald-800/40'],
  no_event_date: ['Add a date to check availability', 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-100/50 dark:border-amber-800/40'],
};
export function AvailabilityPill({ value }) {
  const [text, cls] = AVAIL[value] || AVAIL.unconfirmed;
  return <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 whitespace-nowrap ${cls}`}>{text}</span>;
}

export function DemoBadge() {
  return <span className="text-[9px] font-bold uppercase tracking-wide rounded-full px-2 py-0.5 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-transparent dark:border-amber-800/40 whitespace-nowrap">Demo listing</span>;
}

export function RatingText({ rating, reviewCount }) {
  if (rating == null) return <span className="text-[11px] text-muted dark:text-slate-400">No ratings yet</span>;
  return <span className="text-[11px] font-semibold text-navy dark:text-slate-200">★ {rating.toFixed(1)} <span className="text-muted dark:text-slate-400 font-normal">({reviewCount} reviews)</span></span>;
}

/** Price as a validated total, or the honest reason there isn't one. */
export function PriceText({ option, large = false }) {
  const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  if (option.price != null) {
    return (
      <div>
        <div className={`${large ? 'text-2xl' : 'text-base'} font-extrabold text-navy dark:text-white`}>{inr(option.price)}</div>
        <div className="text-[10px] text-muted dark:text-slate-400">{option.isDemo ? 'Demo price' : 'Advertised estimate · vendor quote required'}{option.pricingType === 'PER_PERSON' ? ` · ${inr(option.basePrice)} per ${option.unit || 'guest'}` : ''}</div>
      </div>
    );
  }
  if (option.basePrice != null) {
    return (
      <div>
        <div className={`${large ? 'text-xl' : 'text-sm'} font-extrabold text-navy dark:text-white`}>{inr(option.basePrice)} <span className="text-xs font-semibold text-muted dark:text-slate-400">/ {option.unit || 'unit'}</span></div>
        <div className="text-[10px] text-muted dark:text-slate-400">{option.pricingType === 'PER_PERSON' ? 'Add a guest count for a total' : 'No fixed total listed'}</div>
      </div>
    );
  }
  return <div className="text-xs text-muted dark:text-slate-400">No price listed yet</div>;
}

/** Art tile: the vendor's own image if any, else a category-icon gradient (no stock photos). */
export function ArtTile({ option, className = 'h-28' }) {
  if (option.images?.[0]) return <img src={option.images[0]} alt="" className={`w-full object-cover rounded-xl ${className}`} />;
  return (
    <div className={`w-full rounded-xl bg-gradient-to-br from-primary-soft to-[#e6dcff] dark:from-primary/30 dark:to-[#2d2557] grid place-items-center text-primary dark:text-[#a5b4fc] ${className}`}>
      <Icon name={categoryIcon(option.category)} size={28} />
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 ${className}`} />;
}

export function SkeletonLine({ className = 'w-full h-3.5' }) {
  return <div className={`animate-pulse rounded-full bg-slate-200/80 dark:bg-slate-800/70 ${className}`} />;
}

export function CardSkeleton({ count = 3 }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white rounded-2xl p-4 shadow-xs border border-gray-100 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-200/70 animate-pulse shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-3/4 rounded-full bg-slate-200/80 animate-pulse" />
              <div className="h-2.5 w-1/2 rounded-full bg-slate-200/50 animate-pulse" />
            </div>
          </div>
          <div className="h-14 rounded-xl bg-slate-100/80 animate-pulse" />
          <div className="flex justify-between items-center pt-2 border-t border-gray-50">
            <div className="h-3 w-16 rounded-full bg-slate-200/60 animate-pulse" />
            <div className="h-7 w-20 rounded-xl bg-slate-200/70 animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton({ title = 'Loading…', count = 3, type = 'cards' }) {
  return (
    <div className="space-y-4 max-w-5xl mx-auto animate-fadeIn">
      {/* Top Header Skeleton */}
      <div className="flex items-center justify-between gap-4 py-1">
        <div className="space-y-2">
          <div className="h-6 w-48 rounded-xl bg-slate-200/80 animate-pulse" />
          <div className="h-3 w-64 rounded-full bg-slate-200/60 animate-pulse" />
        </div>
        <div className="h-9 w-24 rounded-xl bg-slate-200/60 animate-pulse" />
      </div>

      {/* Hero / Overview Card Skeleton */}
      <div className="bg-white rounded-3xl p-5 shadow-xs border border-gray-100 space-y-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-primary-soft animate-pulse shrink-0" />
          <div className="space-y-2 flex-1">
            <div className="h-4 w-1/3 rounded-full bg-slate-200/80 animate-pulse" />
            <div className="h-3 w-1/2 rounded-full bg-slate-200/50 animate-pulse" />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-gray-50">
          <div className="h-16 rounded-2xl bg-slate-100/70 animate-pulse" />
          <div className="h-16 rounded-2xl bg-slate-100/70 animate-pulse" />
          <div className="h-16 rounded-2xl bg-slate-100/70 animate-pulse" />
          <div className="h-16 rounded-2xl bg-slate-100/70 animate-pulse" />
        </div>
      </div>

      {/* Content Skeleton */}
      {type === 'cards' && <CardSkeleton count={count} />}
      {type === 'list' && (
        <div className="space-y-3">
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl p-4 shadow-xs border border-gray-100 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="w-10 h-10 rounded-xl bg-slate-200/70 animate-pulse shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-1/3 rounded-full bg-slate-200/80 animate-pulse" />
                  <div className="h-2.5 w-1/4 rounded-full bg-slate-200/50 animate-pulse" />
                </div>
              </div>
              <div className="h-8 w-24 rounded-xl bg-slate-200/60 animate-pulse shrink-0" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="max-w-4xl mx-auto space-y-4 animate-fadeIn">
      <div className="h-4 w-28 rounded-full bg-slate-200/70 animate-pulse" />
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="h-48 sm:h-64 bg-slate-200/70 animate-pulse" />
        <div className="p-5 sm:p-6 space-y-4">
          <div className="space-y-2">
            <div className="h-6 w-1/2 rounded-xl bg-slate-200/80 animate-pulse" />
            <div className="h-3.5 w-1/3 rounded-full bg-slate-200/60 animate-pulse" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-gray-100">
            <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
          </div>
        </div>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-5 shadow-xs border border-gray-100 space-y-3">
          <div className="h-4 w-1/3 rounded-full bg-slate-200/80 animate-pulse" />
          <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-xs border border-gray-100 space-y-3">
          <div className="h-4 w-1/3 rounded-full bg-slate-200/80 animate-pulse" />
          <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
        </div>
      </div>
    </div>
  );
}

export function CustomerLoadingScreen({ title = 'Loading your workspace', detail = 'Getting the latest STARVNT details...' }) {
  return (
    <div className="min-h-[60vh] grid place-items-center px-4 animate-fadeIn">
      <div className="w-full max-w-3xl bg-white rounded-3xl shadow-sm border border-gray-100 p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-primary-soft text-primary grid place-items-center shrink-0">
            <Icon name="aura" size={18} />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-navy">{title}</div>
            <div className="text-xs text-muted mt-0.5">{detail}</div>
          </div>
        </div>
        <div className="mt-5 grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 space-y-3">
            <div className="h-24 rounded-2xl bg-lavender/80 animate-pulse" />
            <div className="grid grid-cols-2 gap-3">
              <div className="h-20 rounded-2xl bg-gray-100 animate-pulse" />
              <div className="h-20 rounded-2xl bg-gray-100 animate-pulse" />
            </div>
          </div>
          <div className="space-y-3">
            <div className="h-10 rounded-2xl bg-gray-100 animate-pulse" />
            <div className="h-10 rounded-2xl bg-gray-100 animate-pulse" />
            <div className="h-10 rounded-2xl bg-gray-100 animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function CustomerErrorScreen({
  title = "We couldn't load this screen",
  message = "There is a temporary issue on the STARVNT server. Please try again in a moment, or reach out to our customer care team at support@starvnt.com.",
  onRetry,
  action,
}) {
  const supportEmail = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPPORT_EMAIL) || 'support@starvnt.com';

  return (
    <div className="min-h-[60vh] grid place-items-center px-4">
      <div className="w-full max-w-md bg-white dark:bg-[#161926] rounded-3xl shadow-sm border border-red-100 dark:border-red-950/40 p-6 text-center">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-500 grid place-items-center">
          <Icon name="help" size={20} />
        </div>
        <div className="mt-3 text-base font-extrabold text-navy dark:text-white">{title}</div>
        <p className="text-xs text-muted dark:text-slate-400 mt-2 leading-relaxed">{message}</p>
        <div className="mt-5 flex flex-wrap justify-center items-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-xl bg-primary text-white text-xs font-bold px-4 py-2.5 hover:brightness-110 transition shadow-sm shadow-primary/20"
            >
              Try again
            </button>
          )}
          <a
            href={`mailto:${supportEmail}?subject=Issue%20Report%20-%20STARVNT&body=Hi%20STARVNT%20Customer%20Support,%0A%0AI'm%20experiencing%20an%20issue%20with%20my%20workspace:%0A`}
            className="rounded-xl border border-gray-200 dark:border-gray-700 bg-lavender/50 dark:bg-white/5 text-navy dark:text-slate-200 text-xs font-bold px-4 py-2.5 hover:bg-lavender dark:hover:bg-white/10 transition inline-flex items-center gap-1.5"
          >
            <Icon name="mail" size={13} />
            Contact Support
          </a>
          {action}
        </div>
        <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 text-[11px] text-muted dark:text-slate-400">
          Customer Care: <a href={`mailto:${supportEmail}`} className="text-primary hover:underline font-semibold">{supportEmail}</a>
        </div>
      </div>
    </div>
  );
}

/** Tiny fetch hook: { data, error, loading, reload, setData }. */
export function useLoad(loader, deps, { autoRefreshMs = 15000 } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: s.data === null, error: null }));
    loaderRef.current()
      .then((data) => !cancelled && setState({ data, error: null, loading: false }))
      .catch((error) => !cancelled && setState((s) => ({ ...s, error, loading: false })));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  useEffect(() => {
    if (!autoRefreshMs || autoRefreshMs <= 0) return;
    let cancelled = false;
    const refreshSilently = () => {
      if (cancelled || document.visibilityState === 'hidden') return;
      loaderRef.current()
        .then((data) => !cancelled && setState((s) => ({ ...s, data, error: null, loading: false })))
        .catch(() => {});
    };
    const timer = setInterval(refreshSilently, autoRefreshMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshSilently();
    };
    window.addEventListener('focus', refreshSilently);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', refreshSilently);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, autoRefreshMs]);

  return {
    ...state,
    reload: () => setTick((t) => t + 1),
    setData: (data) => setState((s) => ({ ...s, data: typeof data === 'function' ? data(s.data) : data })),
  };
}
