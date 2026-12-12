import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  Hotel,
  LayoutGrid,
  Link2,
  Lock,
  MessageSquare,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  trackAccommodationPlanCreated,
  trackAuraInsightRequested,
  trackBudgetPlanCreated,
  trackCateringPlanCreated,
  trackCheckInModuleEnabled,
  trackGuestImportCompleted,
  trackGuestIntelligenceOpened,
  trackGuestListCreated,
  trackInvitationLinkGenerated,
  trackReportExported,
  trackRsvpManagementOpened,
  trackSeatingPlanCreated,
  trackTransportPlanCreated,
} from '../../analytics/analytics';

interface GuestIntelligenceWorkspaceProps {
  eventId: string;
  token: string | null;
  onBack: () => void;
}

type ModuleTab =
  | 'overview'
  | 'guests'
  | 'functions'
  | 'catering'
  | 'seating'
  | 'accommodation'
  | 'transport'
  | 'checkin'
  | 'hospitality'
  | 'budget'
  | 'communications'
  | 'reports';

interface EventOverviewData {
  event: {
    id: string;
    slug: string;
    title: string;
    categoryKey: string;
    venueName: string;
    city: string;
    eventStartUtc: string;
  };
  rsvpSummary: {
    totalInvitedParties: number;
    totalInvitedCapacity: number;
    respondedParties: number;
    attendingParties: number;
    declinedParties: number;
    maybeParties: number;
    pendingParties: number;
    uniqueConfirmedGuests: number;
    uniqueTentativeGuests: number;
    totalFunctionAttendanceInstances: number;
    responseRatePct: number;
    confirmationRatePct: number;
    vipParties: number;
    vipConfirmedGuests: number;
    accommodationRequiredGuests: number;
    transportRequiredGuests: number;
    totalCheckedInGuests: number;
    checkInRatePct: number;
    primaryFoodCounts: Record<string, number>;
    allergyCounts: Record<string, number>;
    functionHeadcounts: Array<{
      scheduleItemId: string;
      title: string;
      startsAt: string;
      venueName: string;
      capacity: number | null;
      confirmedHeadcount: number;
      tentativeHeadcount: number;
      checkedInCount: number;
      attendingGroups: number;
      overCapacity: boolean;
    }>;
  };
  catering: {
    sessionCount: number;
    totalRecommendedPlates: number;
    totalEstimatedCostMinor: number;
  };
  seating: {
    tableCount: number;
    totalSeatsCapacity: number;
    totalSeatsAssigned: number;
    unseatedConfirmed: number;
  };
  accommodation: {
    roomCount: number;
    totalRoomCapacity: number;
    allocatedOccupants: number;
  };
  transport: {
    totalTrips: number;
    unassignedTrips: number;
  };
  hospitality: {
    totalTasks: number;
    openTasks: number;
  };
  budget: {
    totalEstimatedMinor: number;
    totalPaidMinor: number;
    totalOutstandingMinor: number;
  };
  alerts: Array<{ severity: 'HIGH' | 'MEDIUM' | 'INFO'; module: string; message: string }>;
}

interface GuestGroupRow {
  id: string;
  displayName: string;
  primaryContactName: string;
  email: string;
  phoneE164: string;
  guestCategory: string;
  maxAllowedGuests: number;
  preferredLanguage: string;
  rsvpStatus: string;
  confirmedPartySize: number;
  tentativePartySize: number;
  vipTier: string;
  communicationOptOut: boolean;
  personalInvitePath: string | null;
  checkInPasses?: Array<{ id: string; passReference: string; allowedCount: number; checkedInCount: number; status: string }>;
}

interface CateringSessionRow {
  id: string;
  title: string;
  mealType: string;
  scheduleItemId: string | null;
  confirmedGuests: number;
  staffMealCount: number;
  vendorMealCount: number;
  bufferPercentage: number;
  recommendedPlates: number;
  perPlateCostMinor: number;
  estimatedCostMinor: number;
  scenarios: Array<{ bufferPercentage: number; recommendedPlates: number; estimatedCostMinor: number }>;
}

interface SeatingTableRow {
  id: string;
  zoneName: string;
  tableName: string;
  tableShape: string;
  capacity: number;
  isLocked: boolean;
  isVipReserved: boolean;
  assignments: Array<{
    id: string;
    seatNumber: number;
    provisionalLabel: string;
    guestGroup: { id: string; displayName: string; vipTier: string; guestCategory: string };
  }>;
}

interface ProposedPlacement {
  tableId: string;
  tableName: string;
  zoneName: string;
  seatNumber: number;
  guestGroupId: string;
  guestGroupName: string;
  guestMemberId: string | null;
  guestDisplayName: string;
  reason: string;
}

interface PropertyRow {
  id: string;
  hotelName: string;
  address: string;
  bookingStatus: string;
  rooms: Array<{
    id: string;
    roomReference: string;
    roomType: string;
    capacity: number;
    nightlyRateMinor: number;
    allocations: Array<{
      id: string;
      occupantCount: number;
      checkInDate: string;
      checkOutDate: string;
      status: string;
      guestGroup: { id: string; displayName: string; vipTier: string };
    }>;
  }>;
}

interface TransportData {
  vehicles: Array<{ id: string; vehicleType: string; registrationReference: string; passengerCapacity: number }>;
  drivers: Array<{ id: string; displayName: string; authorizedContact: string }>;
  trips: Array<{
    id: string;
    tripType: string;
    passengerCount: number;
    pickupLocation: string;
    dropLocation: string;
    pickupDateTime: string;
    estimatedEndAt: string;
    status: string;
    guestGroup: { id: string; displayName: string; vipTier: string };
    vehicle: { id: string; registrationReference: string } | null;
    driver: { id: string; displayName: string } | null;
  }>;
}

interface CheckInData {
  passes: Array<{
    id: string;
    passReference: string;
    qrPayloadSigned: string;
    allowedCount: number;
    checkedInCount: number;
    status: string;
    passType: string;
    guestGroup: { id: string; displayName: string; vipTier: string };
  }>;
  logs: Array<{
    id: string;
    arrivedCount: number;
    method: string;
    createdAt: string;
    pass: { passReference: string; guestGroup: { displayName: string } };
  }>;
  summary: { uniqueConfirmedGuests: number; totalCheckedInGuests: number; checkInRatePct: number };
}

interface HospitalityTaskRow {
  id: string;
  assignedStaff: string;
  taskType: string;
  priority: string;
  status: string;
  notes: string;
  guestGroup: { id: string; displayName: string; vipTier: string };
}

interface BudgetData {
  totalEstimatedMinor: number;
  totalCommittedMinor: number;
  totalActualMinor: number;
  totalPaidMinor: number;
  totalOutstandingMinor: number;
  expenses: Array<{
    id: string;
    category: string;
    description: string;
    quantity: number;
    estimatedMinor: number;
    committedMinor: number;
    actualMinor: number;
    paidMinor: number;
    status: string;
    linkedSourceKey: string | null;
  }>;
  whatIfScenario: {
    guestDelta: number;
    cateringImpactMinor: number;
    projectedTotalEstimatedMinor: number;
  };
}

interface CommunicationJobRow {
  id: string;
  category: string;
  channel: string;
  targetSegment: string;
  locale: string;
  recipientCount: number;
  status: string;
  providerNote: string;
  createdAt: string;
}

function inr(minor: number): string {
  return `₹${Math.round((minor || 0) / 100).toLocaleString('en-IN')}`;
}

const SIDEBAR_ITEMS: Array<{ key: ModuleTab; label: string; icon: typeof LayoutGrid }> = [
  { key: 'overview', label: 'Overview', icon: LayoutGrid },
  { key: 'guests', label: 'Guests & CSV', icon: Users },
  { key: 'functions', label: 'Functions & RSVP', icon: Calendar },
  { key: 'catering', label: 'Catering & Food', icon: Utensils },
  { key: 'seating', label: 'Seating Studio', icon: Sparkles },
  { key: 'accommodation', label: 'Stay Intelligence', icon: Hotel },
  { key: 'transport', label: 'Mobility', icon: Car },
  { key: 'checkin', label: 'QR Check-In', icon: QrCode },
  { key: 'hospitality', label: 'VIP Hospitality', icon: Crown },
  { key: 'budget', label: 'Budget Engine', icon: Wallet },
  { key: 'communications', label: 'STARVNT Connect', icon: MessageSquare },
  { key: 'reports', label: 'Reports & CSV', icon: Download },
];

export function GuestIntelligenceWorkspace({ eventId, token, onBack }: GuestIntelligenceWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<ModuleTab>('overview');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const [overview, setOverview] = useState<EventOverviewData | null>(null);
  const [guests, setGuests] = useState<GuestGroupRow[]>([]);
  const [cateringData, setCateringData] = useState<{
    sessions: CateringSessionRow[];
    foodCounts: Record<string, number>;
    allergyCounts: Record<string, number>;
  } | null>(null);
  const [tables, setTables] = useState<SeatingTableRow[]>([]);
  const [seatingProposal, setSeatingProposal] = useState<{
    proposals: ProposedPlacement[];
    unseatedGroups: Array<{ displayName: string; remainingSeatsNeeded: number; reason: string }>;
    lockedTablesPreserved: number;
  } | null>(null);
  const [properties, setProperties] = useState<PropertyRow[]>([]);
  const [transport, setTransport] = useState<TransportData>({ vehicles: [], drivers: [], trips: [] });
  const [checkin, setCheckin] = useState<CheckInData>({
    passes: [],
    logs: [],
    summary: { uniqueConfirmedGuests: 0, totalCheckedInGuests: 0, checkInRatePct: 0 },
  });
  const [vipTasks, setVipTasks] = useState<HospitalityTaskRow[]>([]);
  const [budget, setBudget] = useState<BudgetData | null>(null);
  const [whatIfDelta, setWhatIfDelta] = useState(0);
  const [commJobs, setCommJobs] = useState<CommunicationJobRow[]>([]);
  const [personalizedMsgs, setPersonalizedMsgs] = useState<
    Array<{ guestGroupId: string; displayName: string; personalLink: string; message: string }>
  >([]);

  // Guest add + CSV import state
  const [newGuestName, setNewGuestName] = useState('');
  const [newGuestPhone, setNewGuestPhone] = useState('');
  const [newGuestEmail, setNewGuestEmail] = useState('');
  const [newGuestCategory, setNewGuestCategory] = useState('FAMILY');
  const [newGuestMax, setNewGuestMax] = useState('4');
  const [newGuestVip, setNewGuestVip] = useState('NONE');
  const [csvText, setCsvText] = useState('');
  const [csvPreview, setCsvPreview] = useState<{
    validCount: number;
    duplicateCount: number;
    invalidCount: number;
    rows: Array<{
      rowNumber: number;
      displayName: string;
      phoneE164: string;
      email: string;
      guestCategory: string;
      maxAllowedGuests: number;
      vipTier: string;
      preferredLanguage: 'en' | 'bn' | 'hi';
      valid: boolean;
      duplicate: boolean;
      issue: string | null;
    }>;
  } | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Function add form
  const [fnTitle, setFnTitle] = useState('');
  const [fnStartsAt, setFnStartsAt] = useState('');
  const [fnVenue, setFnVenue] = useState('');
  const [fnCapacity, setFnCapacity] = useState('250');

  // Catering add form
  const [mealTitle, setMealTitle] = useState('Grand Reception Dinner');
  const [mealType, setMealType] = useState('DINNER');
  const [mealFnId, setMealFnId] = useState('');
  const [mealStaff, setMealStaff] = useState('15');
  const [mealVendor, setMealVendor] = useState('10');
  const [mealBuffer, setMealBuffer] = useState('10');
  const [mealPlateInr, setMealPlateInr] = useState('1200');

  // Seating forms
  const [tableZone, setTableZone] = useState('Royal Ballroom');
  const [tableName, setTableName] = useState('Table 1');
  const [tableCap, setTableCap] = useState('8');
  const [tableVip, setTableVip] = useState(false);
  const [assignTableId, setAssignTableId] = useState('');
  const [assignGuestId, setAssignGuestId] = useState('');
  const [assignSeatNum, setAssignSeatNum] = useState('1');

  // Accommodation forms
  const [hotelName, setHotelName] = useState('');
  const [roomPropId, setRoomPropId] = useState('');
  const [roomRef, setRoomRef] = useState('Suite 201');
  const [roomCap, setRoomCap] = useState('2');
  const [allocRoomId, setAllocRoomId] = useState('');
  const [allocGuestId, setAllocGuestId] = useState('');
  const [allocCount, setAllocCount] = useState('2');
  const [allocIn, setAllocIn] = useState('2026-12-18');
  const [allocOut, setAllocOut] = useState('2026-12-20');

  // Transport forms
  const [vehReg, setVehReg] = useState('WB-02-SV-1001');
  const [vehCap, setVehCap] = useState('4');
  const [drvName, setDrvName] = useState('');
  const [tripGuestId, setTripGuestId] = useState('');
  const [tripPax, setTripPax] = useState('2');
  const [tripPickup, setTripPickup] = useState('CCU Airport Terminal 2');
  const [tripDrop, setTripDrop] = useState('ITC Royal Bengal');
  const [tripStart, setTripStart] = useState('');
  const [tripEnd, setTripEnd] = useState('');
  const [tripVehId, setTripVehId] = useState('');
  const [tripDrvId, setTripDrvId] = useState('');

  // Check-In Terminal form
  const [scanInput, setScanInput] = useState('');
  const [scanArrivedCount, setScanArrivedCount] = useState('1');
  const [scanResultMsg, setScanResultMsg] = useState<string | null>(null);

  // VIP Task form
  const [vipGuestId, setVipGuestId] = useState('');
  const [vipType, setVipType] = useState('WELCOME_KIT');
  const [vipStaff, setVipStaff] = useState('');
  const [vipNotes, setVipNotes] = useState('');

  // Budget Expense form
  const [expCategory, setExpCategory] = useState('DECORATION');
  const [expDesc, setExpDesc] = useState('');
  const [expEstInr, setExpEstInr] = useState('50000');
  const [expPaidInr, setExpPaidInr] = useState('15000');

  // Communication form
  const [commSegment, setCommSegment] = useState<'ALL' | 'PENDING_RSVP' | 'CONFIRMED' | 'VIP'>('PENDING_RSVP');
  const [commLocale, setCommLocale] = useState<'en' | 'bn' | 'hi'>('en');
  const [commCategory, setCommCategory] = useState('RSVP_REMINDER');

  // Grounded Aura+ Copilot drawer
  const [auraOpen, setAuraOpen] = useState(false);
  const [auraInput, setAuraInput] = useState('');
  const [auraBusy, setAuraBusy] = useState(false);
  const [auraMessages, setAuraMessages] = useState<Array<{ role: 'assistant' | 'user'; text: string }>>([
    {
      role: 'assistant',
      text: 'Hello! I am Aura+ Event Intelligence. Ask me about live confirmed headcounts, vegetarian/allergy counts, catering plates, seating gaps, hotel allocations, or budget balance for this event.',
    },
  ]);
  const [readiness, setReadiness] = useState<Array<{ area: string; status: string; detail: string }>>([]);

  const showToast = (text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(
    async (deltaOverride?: number) => {
      setLoading(true);
      const delta = deltaOverride ?? whatIfDelta;
      const [ov, gs, cat, st, acc, tr, ck, vp, bg, cm] = await Promise.all([
        apiRequest<EventOverviewData>(`/api/events/${eventId}/guest-intelligence`, { token }),
        apiRequest<{ guests: GuestGroupRow[] }>(`/api/events/${eventId}/guests`, { token }),
        apiRequest<{
          sessions: CateringSessionRow[];
          foodCounts: Record<string, number>;
          allergyCounts: Record<string, number>;
        }>(`/api/events/${eventId}/catering`, { token }),
        apiRequest<{ tables: SeatingTableRow[] }>(`/api/events/${eventId}/seating`, { token }),
        apiRequest<{ properties: PropertyRow[] }>(`/api/events/${eventId}/accommodation`, { token }),
        apiRequest<TransportData>(`/api/events/${eventId}/transport`, { token }),
        apiRequest<CheckInData>(`/api/events/${eventId}/checkin`, { token }),
        apiRequest<{ tasks: HospitalityTaskRow[] }>(`/api/events/${eventId}/hospitality`, { token }),
        apiRequest<BudgetData>(`/api/events/${eventId}/budget?whatIfDelta=${delta}`, { token }),
        apiRequest<{ jobs: CommunicationJobRow[] }>(`/api/events/${eventId}/communications`, { token }),
      ]);

      if (ov.ok && ov.data) setOverview(ov.data);
      if (gs.ok && gs.data) setGuests(gs.data.guests || []);
      if (cat.ok && cat.data) setCateringData(cat.data);
      if (st.ok && st.data) setTables(st.data.tables || []);
      if (acc.ok && acc.data) setProperties(acc.data.properties || []);
      if (tr.ok && tr.data) setTransport(tr.data);
      if (ck.ok && ck.data) setCheckin(ck.data);
      if (vp.ok && vp.data) setVipTasks(vp.data.tasks || []);
      if (bg.ok && bg.data) setBudget(bg.data);
      if (cm.ok && cm.data) setCommJobs(cm.data.jobs || []);
      setLoading(false);
    },
    [eventId, token, whatIfDelta],
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    trackGuestIntelligenceOpened({ module_tab: activeTab, event_category: overview?.event.categoryKey });
    if (activeTab === 'functions') {
      trackRsvpManagementOpened({ event_category: overview?.event.categoryKey });
    }
  }, [activeTab, overview?.event.categoryKey]);

  async function downloadCsvReport(reportType: string) {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const resp = await fetch(`/api/events/${eventId}/exports/${reportType}.csv`, {
        credentials: 'include',
        headers,
      });
      if (!resp.ok) {
        showToast('Could not export CSV report.', true);
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `starvnt-${overview?.event.slug || 'event'}-${reportType}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      trackReportExported({ report_type: reportType, format: 'csv' });
      showToast(`Exported ${reportType.replace(/_/g, ' ')} CSV (UTF-8 BOM formula-safe).`);
    } catch {
      showToast('CSV export failed.', true);
    }
  }

  async function askAura(questionText: string) {
    const q = questionText.trim();
    if (!q || auraBusy) return;
    setAuraMessages((prev) => [...prev, { role: 'user', text: q }]);
    setAuraInput('');
    setAuraBusy(true);
    trackAuraInsightRequested({ intent: q.slice(0, 40) });

    const res = await apiRequest<{
      answer: string;
      readinessChecklist: Array<{ area: string; status: string; detail: string }>;
    }>(`/api/events/${eventId}/aura/chat`, {
      method: 'POST',
      token,
      body: { question: q, locale: 'en' },
    });
    setAuraBusy(false);
    if (res.ok && res.data) {
      setAuraMessages((prev) => [...prev, { role: 'assistant', text: res.data!.answer }]);
      if (res.data.readinessChecklist?.length) setReadiness(res.data.readinessChecklist);
    } else {
      setAuraMessages((prev) => [
        ...prev,
        { role: 'assistant', text: res.error?.message || 'Unable to compute event insight right now.' },
      ]);
    }
  }

  const allRooms = properties.flatMap((p) =>
    p.rooms.map((r) => ({ ...r, hotelName: p.hotelName })),
  );

  return (
    <div className="min-h-screen bg-[#050507] text-[#FAF6EE] pb-24 lg:pb-10">
      {/* Top Command Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050507]/95 backdrop-blur px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#E7CA85] hover:border-[#E7CA85] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Invitations</span>
            </button>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#E7CA85]">
                STARVNT GUEST INTELLIGENCE 2.0 · AURA+ AI
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#FAF6EE]">
                {overview?.event.title || 'Event Command Center'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#CFC7B9] hover:text-[#FAF6EE] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setAuraOpen(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#7251B5]/70 bg-[#1B1430] px-3.5 py-1.5 text-xs font-bold text-[#FAF6EE] hover:bg-[#261C45] cursor-pointer"
            >
              <Bot className="h-4 w-4 text-[#E7CA85]" />
              <span>Aura+ Copilot</span>
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed top-20 right-4 z-50 rounded-xl border border-[#C6A64F]/60 bg-[#0D0D14] px-4 py-3 text-xs font-semibold shadow-2xl flex items-center gap-2">
          {toast.isError ? (
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          )}
          <span className={toast.isError ? 'text-rose-200' : 'text-emerald-200'}>{toast.text}</span>
        </div>
      )}

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 grid lg:grid-cols-12 gap-6">
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden lg:block lg:col-span-3 space-y-1.5">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full min-h-[42px] flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#C6A64F] text-[#050507]'
                    : 'border border-transparent text-[#CFC7B9] hover:border-white/10 hover:bg-[#0D0D14] hover:text-[#FAF6EE]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Workspace Stage */}
        <main className="lg:col-span-9 space-y-6">
          {/* Mobile Sub-tab Selector for More/Operations */}
          <div className="flex lg:hidden gap-1.5 overflow-x-auto pb-1">
            {SIDEBAR_ITEMS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-semibold cursor-pointer ${
                  activeTab === item.key
                    ? 'bg-[#C6A64F] text-[#050507]'
                    : 'border border-white/15 bg-[#0D0D14] text-[#CFC7B9]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* ============================================================== */}
          {/* TAB 1: OVERVIEW & LIVE EVENT COMMAND                           */}
          {/* ============================================================== */}
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                <div className="rounded-2xl border border-[#C6A64F]/40 bg-[#0D0D14] p-4 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[#9E968A]">Unique Confirmed Guests</div>
                  <div className="font-mono text-2xl font-bold text-[#E7CA85]">
                    {overview.rsvpSummary.uniqueConfirmedGuests}
                  </div>
                  <div className="text-[11px] text-[#BDB5AA]">
                    {overview.rsvpSummary.attendingParties} attending · {overview.rsvpSummary.pendingParties} pending
                  </div>
                </div>
                <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[#9E968A]">Response Rate</div>
                  <div className="font-mono text-2xl font-bold text-[#FAF6EE]">
                    {overview.rsvpSummary.responseRatePct}%
                  </div>
                  <div className="text-[11px] text-[#BDB5AA]">
                    {overview.rsvpSummary.totalFunctionAttendanceInstances} function attendance slots
                  </div>
                </div>
                <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[#9E968A]">Catering Recommended</div>
                  <div className="font-mono text-2xl font-bold text-emerald-300">
                    {overview.catering.totalRecommendedPlates} plates
                  </div>
                  <div className="text-[11px] text-[#BDB5AA]">{inr(overview.catering.totalEstimatedCostMinor)}</div>
                </div>
                <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[#9E968A]">Live Check-Ins</div>
                  <div className="font-mono text-2xl font-bold text-sky-300">
                    {overview.rsvpSummary.totalCheckedInGuests}
                  </div>
                  <div className="text-[11px] text-[#BDB5AA]">
                    {overview.rsvpSummary.checkInRatePct}% arrived · {overview.seating.unseatedConfirmed} unseated
                  </div>
                </div>
              </div>

              {/* Operational Alerts */}
              {overview.alerts.length > 0 && (
                <div className="rounded-2xl border border-amber-400/35 bg-amber-950/20 p-5 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-200">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Live Operational Alerts ({overview.alerts.length})</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    {overview.alerts.map((al, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-2 rounded-lg bg-[#0A0A0F]/80 px-3 py-2">
                        <span className="text-[#FAF6EE]">{al.message}</span>
                        <span className="font-mono text-[10px] text-[#E7CA85] shrink-0">{al.module}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Function-Wise Headcount Table */}
              <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-semibold text-[#FAF6EE]">
                    Function-Wise Attendance Breakdown
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('functions')}
                    className="text-xs font-semibold text-[#E7CA85] hover:underline cursor-pointer"
                  >
                    Manage Functions →
                  </button>
                </div>
                {overview.rsvpSummary.functionHeadcounts.length === 0 ? (
                  <p className="text-xs text-[#9E968A]">
                    No event functions added yet. Add Haldi, Sangeet, Wedding, Reception, or Conference sessions in the Functions tab.
                  </p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {overview.rsvpSummary.functionHeadcounts.map((fn) => (
                      <div key={fn.scheduleItemId} className="rounded-xl border border-white/10 bg-[#050507] p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm text-[#FAF6EE]">{fn.title}</span>
                          {fn.overCapacity && (
                            <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                              OVER CAPACITY
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#9E968A]">
                          {fn.venueName || 'Venue TBD'} · Capacity: {fn.capacity ?? 'Unlimited'}
                        </div>
                        <div className="flex gap-4 text-xs font-mono pt-1">
                          <span className="text-[#E7CA85]">Confirmed: {fn.confirmedHeadcount}</span>
                          <span className="text-[#BDB5AA]">Maybe: {fn.tentativeHeadcount}</span>
                          <span className="text-sky-300">Checked-In: {fn.checkedInCount}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Budget + Logistics Snapshot */}
              <div className="grid sm:grid-cols-3 gap-4 text-xs">
                <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-1">
                  <div className="text-[#E7CA85] font-bold uppercase tracking-wider text-[10px]">Stay Intelligence</div>
                  <div className="text-lg font-mono font-bold text-[#FAF6EE]">
                    {overview.accommodation.allocatedOccupants}/{overview.accommodation.totalRoomCapacity} beds
                  </div>
                  <div className="text-[#9E968A]">{overview.accommodation.roomCount} rooms configured</div>
                </div>
                <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-1">
                  <div className="text-[#E7CA85] font-bold uppercase tracking-wider text-[10px]">Mobility</div>
                  <div className="text-lg font-mono font-bold text-[#FAF6EE]">{overview.transport.totalTrips} trips</div>
                  <div className="text-[#9E968A]">{overview.transport.unassignedTrips} awaiting vehicle/driver</div>
                </div>
                <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-1">
                  <div className="text-[#E7CA85] font-bold uppercase tracking-wider text-[10px]">Budget Balance</div>
                  <div className="text-lg font-mono font-bold text-[#FAF6EE]">
                    {inr(overview.budget.totalOutstandingMinor)} due
                  </div>
                  <div className="text-[#9E968A]">
                    Paid {inr(overview.budget.totalPaidMinor)} of {inr(overview.budget.totalEstimatedMinor)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: MASTER GUEST LIST, PERSONALIZED LINKS & CSV IMPORT      */}
          {/* ============================================================== */}
          {activeTab === 'guests' && (
            <div className="space-y-6">
              {/* Add Guest Party Form */}
              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  const res = await apiRequest(`/api/events/${eventId}/guests`, {
                    method: 'POST',
                    token,
                    body: {
                      displayName: newGuestName,
                      phoneE164: newGuestPhone,
                      email: newGuestEmail,
                      guestCategory: newGuestCategory,
                      maxAllowedGuests: Math.max(1, Number(newGuestMax) || 2),
                      vipTier: newGuestVip,
                    },
                  });
                  if (res.ok) {
                    setNewGuestName('');
                    setNewGuestPhone('');
                    setNewGuestEmail('');
                    trackGuestListCreated({ party_count: 1 });
                    showToast('Guest party added with unique personalized RSVP link.');
                    void loadAll();
                  } else {
                    showToast(res.error?.message || 'Failed to add guest party.', true);
                  }
                }}
                className="rounded-2xl border border-[#C6A64F]/40 bg-[#0D0D14] p-5 grid sm:grid-cols-6 gap-3 text-xs"
              >
                <div className="sm:col-span-6 flex items-center justify-between">
                  <h2 className="font-display text-xl font-semibold text-[#FAF6EE]">Add Guest / Family Party</h2>
                  <button
                    type="button"
                    onClick={() => void downloadCsvReport('master_guests')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-[#E7CA85] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Master CSV</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={newGuestName}
                  onChange={(e) => setNewGuestName(e.target.value)}
                  placeholder="Guest / Family Name (e.g. Banerjee Family)"
                  className="sm:col-span-2 rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                />
                <input
                  type="tel"
                  value={newGuestPhone}
                  onChange={(e) => setNewGuestPhone(e.target.value)}
                  placeholder="Phone (+91...)"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                />
                <input
                  type="email"
                  value={newGuestEmail}
                  onChange={(e) => setNewGuestEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                />
                <select
                  value={newGuestCategory}
                  onChange={(e) => setNewGuestCategory(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                >
                  <option value="FAMILY">Family</option>
                  <option value="BRIDE_SIDE">Bride Side</option>
                  <option value="GROOM_SIDE">Groom Side</option>
                  <option value="FRIENDS">Friends</option>
                  <option value="CORPORATE">Corporate</option>
                  <option value="VIP">VIP</option>
                  <option value="OUTSTATION">Outstation</option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={newGuestMax}
                    onChange={(e) => setNewGuestMax(e.target.value)}
                    title="Max Allowed Guests"
                    className="w-16 rounded-lg border border-white/15 bg-[#050507] px-2 py-2 text-[#FAF6EE]"
                  />
                  <select
                    value={newGuestVip}
                    onChange={(e) => setNewGuestVip(e.target.value)}
                    className="flex-1 rounded-lg border border-white/15 bg-[#050507] px-2 py-2 text-[#FAF6EE]"
                  >
                    <option value="NONE">Std</option>
                    <option value="VIP">VIP</option>
                    <option value="VVIP">VVIP</option>
                    <option value="CHIEF_GUEST">Chief</option>
                    <option value="ELDER">Elder</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="sm:col-span-6 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C6A64F] px-4 py-2 font-bold text-[#050507] hover:bg-[#E7CA85] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Guest &amp; Generate Personal Invite Link</span>
                </button>
              </form>

              {/* CSV Bulk Import Wizard */}
              <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-5 space-y-3 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#E7CA85]">
                  <Upload className="h-4 w-4" />
                  <span>Bulk CSV Guest Import (Preview + Duplicate Detection)</span>
                </div>
                <textarea
                  rows={3}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={'Name,Phone,Email,Category,MaxAllowed,VIP\nChatterjee Family,+919830011223,c@example.com,BRIDE_SIDE,4,VIP\nDr. Sen,+919830099887,sen@example.com,FRIENDS,2,NONE'}
                  className="w-full rounded-xl border border-white/15 bg-[#050507] p-3 font-mono text-[11px] text-[#FAF6EE]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<NonNullable<typeof csvPreview>>(
                        `/api/events/${eventId}/guests/import/preview`,
                        { method: 'POST', token, body: { csvText } },
                      );
                      if (res.ok && res.data) {
                        setCsvPreview(res.data);
                      } else {
                        showToast(res.error?.message || 'CSV preview failed.', true);
                      }
                    }}
                    className="rounded-lg border border-[#C6A64F]/50 px-4 py-2 font-semibold text-[#E7CA85] cursor-pointer"
                  >
                    Preview Import
                  </button>
                  {csvPreview && csvPreview.validCount > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        const validRows = csvPreview.rows.filter((r) => r.valid && !r.duplicate);
                        const res = await apiRequest<{ importedCount: number; skippedCount: number }>(
                          `/api/events/${eventId}/guests/import/commit`,
                          { method: 'POST', token, body: { rows: validRows, skipDuplicates: true } },
                        );
                        if (res.ok && res.data) {
                          trackGuestImportCompleted({
                            imported_count: res.data.importedCount,
                            skipped_count: res.data.skippedCount,
                          });
                          showToast(`Imported ${res.data.importedCount} guest party(ies).`);
                          setCsvPreview(null);
                          setCsvText('');
                          void loadAll();
                        }
                      }}
                      className="rounded-lg bg-[#C6A64F] px-4 py-2 font-bold text-[#050507] cursor-pointer"
                    >
                      Commit {csvPreview.validCount} Valid Rows
                    </button>
                  )}
                </div>
                {csvPreview && (
                  <div className="rounded-lg border border-white/10 bg-[#050507] p-3 space-y-1 text-[11px]">
                    <div className="text-[#E7CA85]">
                      Ready: {csvPreview.validCount} · Duplicates skipped: {csvPreview.duplicateCount} · Invalid:{' '}
                      {csvPreview.invalidCount}
                    </div>
                  </div>
                )}
              </div>

              {/* Master Guest Table */}
              <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-5 space-y-3">
                <h3 className="font-display text-xl font-semibold text-[#FAF6EE]">
                  Master Guest List ({guests.length})
                </h3>
                {guests.length === 0 ? (
                  <p className="text-xs text-[#9E968A]">No guests added yet. Add a party above or import via CSV.</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {guests.map((g) => (
                      <div
                        key={g.id}
                        className="rounded-xl border border-white/10 bg-[#050507] p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-[#FAF6EE]">{g.displayName}</span>
                            <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-[#E7CA85]">
                              {g.guestCategory}
                            </span>
                            {g.vipTier !== 'NONE' && (
                              <span className="rounded bg-[#7251B5]/30 border border-[#7251B5] px-2 py-0.5 text-[10px] text-[#FAF6EE]">
                                {g.vipTier}
                              </span>
                            )}
                            <span className="font-mono text-[11px] text-emerald-300">
                              {g.rsvpStatus} ({g.confirmedPartySize}/{g.maxAllowedGuests})
                            </span>
                          </div>
                          <div className="text-[11px] text-[#9E968A]">
                            {[g.phoneE164, g.email].filter(Boolean).join(' · ') || 'No contact stored'}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {g.personalInvitePath && (
                            <button
                              type="button"
                              onClick={() => {
                                const fullUrl = `${window.location.origin}${g.personalInvitePath}`;
                                void navigator.clipboard?.writeText(fullUrl);
                                setCopiedToken(g.id);
                                setTimeout(() => setCopiedToken(null), 2000);
                                trackInvitationLinkGenerated({ action: 'copy' });
                                showToast('Copied personalized RSVP link.');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#C6A64F]/50 px-2.5 py-1.5 text-[11px] font-semibold text-[#E7CA85] cursor-pointer"
                            >
                              {copiedToken === g.id ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                              <span>{copiedToken === g.id ? 'Copied' : 'Copy RSVP Link'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiRequest(`/api/events/${eventId}/guests/${g.id}/rsvp`, {
                                method: 'POST',
                                token,
                                body: {
                                  rsvpStatus: g.rsvpStatus === 'ATTENDING' ? 'DECLINED' : 'ATTENDING',
                                  confirmedPartySize: g.rsvpStatus === 'ATTENDING' ? 0 : g.maxAllowedGuests,
                                },
                              });
                              if (res.ok) {
                                showToast('Host RSVP updated.');
                                void loadAll();
                              }
                            }}
                            className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#D6CFC3] hover:border-[#E7CA85] cursor-pointer"
                          >
                            {g.rsvpStatus === 'ATTENDING' ? 'Mark Declined' : `Confirm (${g.maxAllowedGuests})`}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiRequest(`/api/events/${eventId}/guests/${g.id}/regenerate-token`, {
                                method: 'POST',
                                token,
                              });
                              if (res.ok) {
                                trackInvitationLinkGenerated({ action: 'regenerate' });
                                showToast('Personalized link rotated.');
                                void loadAll();
                              }
                            }}
                            className="rounded-lg border border-white/15 px-2 py-1.5 text-[11px] text-[#BDB5AA] hover:text-[#FAF6EE] cursor-pointer"
                            title="Regenerate personal link"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/events/${eventId}/guests/${g.id}`, { method: 'DELETE', token });
                              showToast('Guest archived.');
                              void loadAll();
                            }}
                            className="rounded-lg border border-rose-500/30 px-2 py-1.5 text-[11px] text-rose-300 cursor-pointer"
                            title="Archive guest"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: MULTI-FUNCTION EVENT MANAGER                            */}
          {/* ============================================================== */}
          {activeTab === 'functions' && (
            <div className="space-y-6">
              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  const res = await apiRequest(`/api/events/${eventId}/functions`, {
                    method: 'POST',
                    token,
                    body: {
                      title: fnTitle,
                      startsAt: fnStartsAt || new Date(Date.now() + 7 * 86400000).toISOString(),
                      venueName: fnVenue,
                      capacity: fnCapacity ? Number(fnCapacity) : null,
                    },
                  });
                  if (res.ok) {
                    setFnTitle('');
                    setFnVenue('');
                    showToast('Event function added.');
                    void loadAll();
                  } else {
                    showToast(res.error?.message || 'Failed to add function.', true);
                  }
                }}
                className="rounded-2xl border border-[#C6A64F]/40 bg-[#0D0D14] p-5 grid sm:grid-cols-4 gap-3 text-xs"
              >
                <div className="sm:col-span-4 font-display text-xl font-semibold">Add Celebration Function</div>
                <input
                  type="text"
                  required
                  value={fnTitle}
                  onChange={(e) => setFnTitle(e.target.value)}
                  placeholder="Function (e.g. Sangeet Night)"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                />
                <input
                  type="datetime-local"
                  required
                  value={fnStartsAt}
                  onChange={(e) => setFnStartsAt(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                />
                <input
                  type="text"
                  value={fnVenue}
                  onChange={(e) => setFnVenue(e.target.value)}
                  placeholder="Venue Hall"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={fnCapacity}
                    onChange={(e) => setFnCapacity(e.target.value)}
                    placeholder="Cap"
                    className="w-24 rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                  />
                  <button
                    type="submit"
                    className="flex-1 rounded-lg bg-[#C6A64F] px-3 py-2 font-bold text-[#050507] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </form>

              <div className="grid sm:grid-cols-2 gap-4">
                {(overview?.rsvpSummary.functionHeadcounts || []).map((fn) => (
                  <div key={fn.scheduleItemId} className="rounded-2xl border border-white/12 bg-[#0D0D14] p-5 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-xl font-semibold text-[#FAF6EE]">{fn.title}</h3>
                        <div className="text-[#9E968A]">
                          {new Date(fn.startsAt).toLocaleString('en-IN')} · {fn.venueName || 'Venue TBD'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/events/${eventId}/functions/${fn.scheduleItemId}`, {
                            method: 'DELETE',
                            token,
                          });
                          void loadAll();
                        }}
                        className="text-rose-300 hover:text-rose-200 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-3 font-mono pt-1">
                      <span className="text-[#E7CA85]">Confirmed: {fn.confirmedHeadcount}</span>
                      <span className="text-[#BDB5AA]">Maybe: {fn.tentativeHeadcount}</span>
                      <span className="text-sky-300">Checked-In: {fn.checkedInCount}</span>
                      <span className="text-[#9E968A]">Cap: {fn.capacity ?? '∞'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 4: CATERING & FOOD PREFERENCE INTELLIGENCE                 */}
          {/* ============================================================== */}
          {activeTab === 'catering' && (
            <div className="space-y-6">
              {/* Primary Food Preference + Separate Allergy Flags */}
              {cateringData && (
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-5 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#E7CA85]">
                      Primary Food Categories (Matches Unique Confirmed)
                    </h3>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {Object.entries(cateringData.foodCounts).map(([k, v]) => (
                        <div key={k} className="flex justify-between rounded-lg bg-[#050507] px-3 py-2">
                          <span className="text-[#CFC7B9]">{k.replace(/_/g, ' ')}</span>
                          <span className="font-mono font-bold text-[#E7CA85]">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-5 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      Overlapping Allergy &amp; Safety Flags
                    </h3>
                    {Object.keys(cateringData.allergyCounts).length === 0 ? (
                      <p className="text-xs text-[#9E968A]">No allergy flags reported by confirmed guests yet.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2 text-xs">
                        {Object.entries(cateringData.allergyCounts).map(([k, v]) => (
                          <span
                            key={k}
                            className="rounded-lg border border-amber-400/40 bg-amber-950/30 px-3 py-1.5 font-mono text-amber-200"
                          >
                            {k.replace(/_/g, ' ')}: {v}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Create Meal Session */}
              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  const res = await apiRequest(`/api/events/${eventId}/catering`, {
                    method: 'POST',
                    token,
                    body: {
                      title: mealTitle,
                      mealType,
                      scheduleItemId: mealFnId || null,
                      staffMealCount: Number(mealStaff) || 0,
                      vendorMealCount: Number(mealVendor) || 0,
                      bufferPercentage: Number(mealBuffer) || 5,
                      perPlateCostMinor: Math.round((Number(mealPlateInr) || 0) * 100),
                    },
                  });
                  if (res.ok) {
                    trackCateringPlanCreated({ meal_type: mealType });
                    showToast('Catering meal session created.');
                    void loadAll();
                  }
                }}
                className="rounded-2xl border border-[#C6A64F]/40 bg-[#0D0D14] p-5 grid sm:grid-cols-4 gap-3 text-xs"
              >
                <div className="sm:col-span-4 font-display text-xl font-semibold">Add Catering Meal Session</div>
                <input
                  type="text"
                  required
                  value={mealTitle}
                  onChange={(e) => setMealTitle(e.target.value)}
                  placeholder="Session Title"
                  className="sm:col-span-2 rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                />
                <select
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                >
                  <option value="DINNER">Dinner</option>
                  <option value="LUNCH">Lunch</option>
                  <option value="BREAKFAST">Breakfast</option>
                  <option value="HIGH_TEA">High Tea</option>
                  <option value="SNACKS">Snacks</option>
                </select>
                <select
                  value={mealFnId}
                  onChange={(e) => setMealFnId(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                >
                  <option value="">All Event Confirmed Guests</option>
                  {(overview?.rsvpSummary.functionHeadcounts || []).map((f) => (
                    <option key={f.scheduleItemId} value={f.scheduleItemId}>
                      Link to {f.title}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  value={mealStaff}
                  onChange={(e) => setMealStaff(e.target.value)}
                  placeholder="Staff Meals"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                />
                <input
                  type="number"
                  min={0}
                  value={mealVendor}
                  onChange={(e) => setMealVendor(e.target.value)}
                  placeholder="Vendor Meals"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                />
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={mealBuffer}
                  onChange={(e) => setMealBuffer(e.target.value)}
                  placeholder="Buffer %"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                />
                <input
                  type="number"
                  min={0}
                  value={mealPlateInr}
                  onChange={(e) => setMealPlateInr(e.target.value)}
                  placeholder="Per Plate ₹"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                />
                <button
                  type="submit"
                  className="sm:col-span-4 min-h-[40px] rounded-xl bg-[#C6A64F] font-bold text-[#050507] cursor-pointer"
                >
                  Save Meal Session &amp; Calculate Plates
                </button>
              </form>

              {/* Meal Sessions List with Buffer Scenarios & Deduplicated Budget Link */}
              <div className="space-y-4">
                {(cateringData?.sessions || []).map((s) => (
                  <div key={s.id} className="rounded-2xl border border-white/12 bg-[#0D0D14] p-5 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display text-xl font-semibold text-[#FAF6EE]">{s.title}</h4>
                        <div className="text-[#9E968A]">
                          Guests: {s.confirmedGuests} + Staff: {s.staffMealCount} + Vendors: {s.vendorMealCount} · Buffer{' '}
                          {s.bufferPercentage}%
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-lg font-bold text-[#E7CA85]">
                          {s.recommendedPlates} Plates · {inr(s.estimatedCostMinor)}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiRequest(`/api/events/${eventId}/catering/${s.id}/link-budget`, {
                              method: 'POST',
                              token,
                            });
                            if (res.ok) {
                              trackCateringPlanCreated({ meal_type: s.mealType, linked_to_budget: true });
                              showToast('Synced to Event Budget (deduplicated — zero double-counting).');
                              void loadAll();
                            }
                          }}
                          className="mt-1 rounded-lg border border-[#C6A64F]/50 px-3 py-1 text-[11px] font-semibold text-[#E7CA85] cursor-pointer"
                        >
                          Sync to Event Budget
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 pt-1">
                      {s.scenarios.map((sc) => (
                        <div key={sc.bufferPercentage} className="rounded-lg bg-[#050507] p-2.5 text-center">
                          <div className="text-[10px] text-[#9E968A]">+{sc.bufferPercentage}% Buffer</div>
                          <div className="font-mono font-bold text-[#FAF6EE]">{sc.recommendedPlates} pl</div>
                          <div className="font-mono text-[11px] text-[#E7CA85]">{inr(sc.estimatedCostMinor)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 5: SMART SEATING STUDIO + AURA+ DETERMINISTIC OPTIMIZER    */}
          {/* ============================================================== */}
          {activeTab === 'seating' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#7251B5]/50 bg-[#141024] p-4">
                <div>
                  <div className="text-xs font-bold text-[#E7CA85] uppercase tracking-wider">
                    Aura+ Deterministic Seating Optimizer
                  </div>
                  <p className="text-xs text-[#D6CFC3]">
                    Preview VIP &amp; family-grouped seat placements without modifying locked tables. Nothing is saved until you click Approve.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest<NonNullable<typeof seatingProposal>>(
                      `/api/events/${eventId}/seating/aura-proposal`,
                      { method: 'POST', token, body: {} },
                    );
                    if (res.ok && res.data) {
                      setSeatingProposal(res.data);
                      showToast(`Generated ${res.data.proposals.length} proposed seat placement(s) for review.`);
                    }
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#7251B5] px-4 py-2 text-xs font-bold text-[#FAF6EE] cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-[#E7CA85]" />
                  <span>Preview Aura+ Seating Proposal</span>
                </button>
              </div>

              {seatingProposal && (
                <div className="rounded-2xl border border-[#E7CA85]/50 bg-[#18140C] p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-[#E7CA85]">
                      Proposed Placements ({seatingProposal.proposals.length}) · Locked Tables Preserved:{' '}
                      {seatingProposal.lockedTablesPreserved}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setSeatingProposal(null)}
                        className="rounded-lg border border-white/20 px-3 py-1.5 text-[#CFC7B9] cursor-pointer"
                      >
                        Discard
                      </button>
                      {seatingProposal.proposals.length > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiRequest(`/api/events/${eventId}/seating/apply-proposal`, {
                              method: 'POST',
                              token,
                              body: { placements: seatingProposal.proposals },
                            });
                            if (res.ok) {
                              trackSeatingPlanCreated({ mode: 'aura_proposal' });
                              setSeatingProposal(null);
                              showToast('Approved Aura+ seating proposal applied.');
                              void loadAll();
                            } else {
                              showToast(res.error?.message || 'Could not apply proposal.', true);
                            }
                          }}
                          className="rounded-lg bg-[#C6A64F] px-4 py-1.5 font-bold text-[#050507] cursor-pointer"
                        >
                          Approve &amp; Apply Proposal
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1.5">
                    {seatingProposal.proposals.map((p, i) => (
                      <div key={i} className="flex justify-between rounded bg-[#050507] px-3 py-1.5">
                        <span>
                          <strong>{p.guestDisplayName}</strong> → {p.tableName} Seat #{p.seatNumber}
                        </span>
                        <span className="text-[#9E968A]">{p.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Create Table + Manual Seat Assignment */}
              <div className="grid md:grid-cols-2 gap-4 text-xs">
                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    const res = await apiRequest(`/api/events/${eventId}/seating/tables`, {
                      method: 'POST',
                      token,
                      body: {
                        zoneName: tableZone,
                        tableName,
                        capacity: Math.max(1, Number(tableCap) || 8),
                        isVipReserved: tableVip,
                      },
                    });
                    if (res.ok) {
                      trackSeatingPlanCreated({ mode: 'manual' });
                      showToast(`Table "${tableName}" created.`);
                      void loadAll();
                    }
                  }}
                  className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-2.5"
                >
                  <div className="font-semibold text-[#E7CA85]">Add Seating Table</div>
                  <input
                    type="text"
                    value={tableZone}
                    onChange={(e) => setTableZone(e.target.value)}
                    placeholder="Zone"
                    className="w-full rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={tableName}
                      onChange={(e) => setTableName(e.target.value)}
                      placeholder="Table Name"
                      className="flex-1 rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                    />
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={tableCap}
                      onChange={(e) => setTableCap(e.target.value)}
                      className="w-20 rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-1.5">
                      <input type="checkbox" checked={tableVip} onChange={(e) => setTableVip(e.target.checked)} />
                      <span>VIP Reserved Table</span>
                    </label>
                    <button type="submit" className="rounded-lg bg-[#C6A64F] px-4 py-1.5 font-bold text-[#050507] cursor-pointer">
                      Add Table
                    </button>
                  </div>
                </form>

                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    const res = await apiRequest(`/api/events/${eventId}/seating/assignments`, {
                      method: 'POST',
                      token,
                      body: {
                        tableId: assignTableId,
                        guestGroupId: assignGuestId,
                        seatNumber: Number(assignSeatNum) || 1,
                      },
                    });
                    if (res.ok) {
                      showToast('Seat assigned.');
                      void loadAll();
                    } else {
                      showToast(res.error?.message || 'Seat assignment rejected.', true);
                    }
                  }}
                  className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-2.5"
                >
                  <div className="font-semibold text-[#E7CA85]">Assign Guest Seat</div>
                  <select
                    required
                    value={assignTableId}
                    onChange={(e) => setAssignTableId(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                  >
                    <option value="">Select Table</option>
                    {tables.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.tableName} ({t.assignments.length}/{t.capacity})
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <select
                      required
                      value={assignGuestId}
                      onChange={(e) => setAssignGuestId(e.target.value)}
                      className="flex-1 rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                    >
                      <option value="">Select Guest Party</option>
                      {guests.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.displayName} ({g.rsvpStatus})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={assignSeatNum}
                      onChange={(e) => setAssignSeatNum(e.target.value)}
                      placeholder="Seat #"
                      className="w-20 rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                    />
                  </div>
                  <button type="submit" className="w-full rounded-lg bg-[#C6A64F] py-1.5 font-bold text-[#050507] cursor-pointer">
                    Assign Seat
                  </button>
                </form>
              </div>

              {/* Tables Floor Grid */}
              <div className="grid sm:grid-cols-2 gap-4">
                {tables.map((t) => (
                  <div key={t.id} className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase text-[#9E968A]">{t.zoneName}</span>
                        <h4 className="font-display text-lg font-semibold text-[#FAF6EE]">
                          {t.tableName} ({t.assignments.length}/{t.capacity})
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/events/${eventId}/seating/tables/${t.id}`, {
                            method: 'PATCH',
                            token,
                            body: { isLocked: !t.isLocked },
                          });
                          void loadAll();
                        }}
                        className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${
                          t.isLocked ? 'bg-amber-500/20 text-amber-200' : 'border border-white/15 text-[#9E968A]'
                        }`}
                      >
                        <Lock className="h-3 w-3" />
                        <span>{t.isLocked ? 'Locked' : 'Lock'}</span>
                      </button>
                    </div>
                    <div className="space-y-1">
                      {t.assignments.map((a) => (
                        <div key={a.id} className="flex items-center justify-between rounded bg-[#050507] px-2.5 py-1.5">
                          <span>
                            <strong className="text-[#E7CA85]">#{a.seatNumber}</strong> {a.provisionalLabel || a.guestGroup.displayName}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/events/${eventId}/seating/assignments/${a.id}`, {
                                method: 'DELETE',
                                token,
                              });
                              void loadAll();
                            }}
                            className="text-rose-300 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 6: STAY INTELLIGENCE (ACCOMMODATION)                       */}
          {/* ============================================================== */}
          {activeTab === 'accommodation' && (
            <div className="space-y-6 text-xs">
              <div className="grid md:grid-cols-3 gap-4">
                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    const res = await apiRequest(`/api/events/${eventId}/accommodation/properties`, {
                      method: 'POST',
                      token,
                      body: { hotelName },
                    });
                    if (res.ok) {
                      setHotelName('');
                      trackAccommodationPlanCreated({ entity: 'property' });
                      showToast('Hotel property added.');
                      void loadAll();
                    }
                  }}
                  className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-2.5"
                >
                  <div className="font-semibold text-[#E7CA85]">1. Add Hotel Property</div>
                  <input
                    type="text"
                    required
                    value={hotelName}
                    onChange={(e) => setHotelName(e.target.value)}
                    placeholder="Hotel Name (e.g. ITC Royal Bengal)"
                    className="w-full rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                  />
                  <button type="submit" className="w-full rounded-lg bg-[#C6A64F] py-2 font-bold text-[#050507] cursor-pointer">
                    Add Property
                  </button>
                </form>

                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    const res = await apiRequest(`/api/events/${eventId}/accommodation/rooms`, {
                      method: 'POST',
                      token,
                      body: { propertyId: roomPropId, roomReference: roomRef, capacity: Number(roomCap) || 2 },
                    });
                    if (res.ok) {
                      trackAccommodationPlanCreated({ entity: 'room' });
                      showToast('Room added.');
                      void loadAll();
                    }
                  }}
                  className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-2.5"
                >
                  <div className="font-semibold text-[#E7CA85]">2. Add Room Inventory</div>
                  <select
                    required
                    value={roomPropId}
                    onChange={(e) => setRoomPropId(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                  >
                    <option value="">Select Hotel</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.hotelName}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={roomRef}
                      onChange={(e) => setRoomRef(e.target.value)}
                      placeholder="Room #"
                      className="flex-1 rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                    />
                    <input
                      type="number"
                      min={1}
                      value={roomCap}
                      onChange={(e) => setRoomCap(e.target.value)}
                      className="w-16 rounded-lg border border-white/15 bg-[#050507] px-2 py-2 text-[#FAF6EE]"
                    />
                  </div>
                  <button type="submit" className="w-full rounded-lg bg-[#C6A64F] py-2 font-bold text-[#050507] cursor-pointer">
                    Add Room
                  </button>
                </form>

                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    const res = await apiRequest(`/api/events/${eventId}/accommodation/allocations`, {
                      method: 'POST',
                      token,
                      body: {
                        roomId: allocRoomId,
                        guestGroupId: allocGuestId,
                        occupantCount: Number(allocCount) || 1,
                        checkInDate: allocIn,
                        checkOutDate: allocOut,
                      },
                    });
                    if (res.ok) {
                      trackAccommodationPlanCreated({ entity: 'allocation' });
                      showToast('Room allocated (overlap-checked).');
                      void loadAll();
                    } else {
                      showToast(res.error?.message || 'Allocation conflict.', true);
                    }
                  }}
                  className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-2"
                >
                  <div className="font-semibold text-[#E7CA85]">3. Allocate Room</div>
                  <select
                    required
                    value={allocRoomId}
                    onChange={(e) => setAllocRoomId(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#050507] px-2 py-1.5 text-[#FAF6EE]"
                  >
                    <option value="">Select Room</option>
                    {allRooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.hotelName} · {r.roomReference} (Cap {r.capacity})
                      </option>
                    ))}
                  </select>
                  <select
                    required
                    value={allocGuestId}
                    onChange={(e) => setAllocGuestId(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#050507] px-2 py-1.5 text-[#FAF6EE]"
                  >
                    <option value="">Select Guest</option>
                    {guests.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.displayName}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="date"
                      value={allocIn}
                      onChange={(e) => setAllocIn(e.target.value)}
                      className="rounded border border-white/15 bg-[#050507] px-1.5 py-1 text-[10px]"
                    />
                    <input
                      type="date"
                      value={allocOut}
                      onChange={(e) => setAllocOut(e.target.value)}
                      className="rounded border border-white/15 bg-[#050507] px-1.5 py-1 text-[10px]"
                    />
                    <input
                      type="number"
                      min={1}
                      value={allocCount}
                      onChange={(e) => setAllocCount(e.target.value)}
                      className="rounded border border-white/15 bg-[#050507] px-2 py-1 text-[11px]"
                    />
                  </div>
                  <button type="submit" className="w-full rounded-lg bg-[#C6A64F] py-1.5 font-bold text-[#050507] cursor-pointer">
                    Allocate
                  </button>
                </form>
              </div>

              {properties.map((p) => (
                <div key={p.id} className="rounded-2xl border border-white/12 bg-[#0D0D14] p-5 space-y-3">
                  <div className="font-display text-xl font-semibold text-[#FAF6EE]">{p.hotelName}</div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {p.rooms.map((r) => (
                      <div key={r.id} className="rounded-xl border border-white/10 bg-[#050507] p-3.5 space-y-2">
                        <div className="flex justify-between font-semibold">
                          <span className="text-[#E7CA85]">{r.roomReference}</span>
                          <span className="text-[#9E968A]">Cap {r.capacity}</span>
                        </div>
                        {r.allocations.map((a) => (
                          <div key={a.id} className="flex justify-between text-[11px] border-t border-white/10 pt-1.5">
                            <span>
                              {a.guestGroup.displayName} ({a.occupantCount}) · {a.checkInDate} → {a.checkOutDate}
                            </span>
                            <span className="font-mono text-emerald-300">{a.status}</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 7: MOBILITY INTELLIGENCE (TRANSPORT)                       */}
          {/* ============================================================== */}
          {activeTab === 'transport' && (
            <div className="space-y-6 text-xs">
              <div className="grid md:grid-cols-2 gap-4">
                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    const res = await apiRequest(`/api/events/${eventId}/transport/vehicles`, {
                      method: 'POST',
                      token,
                      body: { registrationReference: vehReg, passengerCapacity: Number(vehCap) || 4 },
                    });
                    if (res.ok) {
                      trackTransportPlanCreated({ entity: 'vehicle' });
                      showToast('Vehicle added.');
                      void loadAll();
                    }
                  }}
                  className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 flex gap-2 items-end"
                >
                  <div className="flex-1">
                    <label className="block text-[10px] text-[#E7CA85] mb-1">Add Vehicle</label>
                    <input
                      type="text"
                      required
                      value={vehReg}
                      onChange={(e) => setVehReg(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                    />
                  </div>
                  <input
                    type="number"
                    min={1}
                    value={vehCap}
                    onChange={(e) => setVehCap(e.target.value)}
                    className="w-16 rounded-lg border border-white/15 bg-[#050507] px-2 py-2"
                  />
                  <button type="submit" className="rounded-lg bg-[#C6A64F] px-3 py-2 font-bold text-[#050507] cursor-pointer">
                    Add
                  </button>
                </form>

                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    const res = await apiRequest(`/api/events/${eventId}/transport/drivers`, {
                      method: 'POST',
                      token,
                      body: { displayName: drvName },
                    });
                    if (res.ok) {
                      setDrvName('');
                      trackTransportPlanCreated({ entity: 'driver' });
                      showToast('Driver added.');
                      void loadAll();
                    }
                  }}
                  className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 flex gap-2 items-end"
                >
                  <div className="flex-1">
                    <label className="block text-[10px] text-[#E7CA85] mb-1">Add Authorized Driver</label>
                    <input
                      type="text"
                      required
                      value={drvName}
                      onChange={(e) => setDrvName(e.target.value)}
                      placeholder="Driver Name"
                      className="w-full rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-[#FAF6EE]"
                    />
                  </div>
                  <button type="submit" className="rounded-lg bg-[#C6A64F] px-3 py-2 font-bold text-[#050507] cursor-pointer">
                    Add
                  </button>
                </form>
              </div>

              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  const res = await apiRequest(`/api/events/${eventId}/transport/trips`, {
                    method: 'POST',
                    token,
                    body: {
                      guestGroupId: tripGuestId,
                      passengerCount: Number(tripPax) || 1,
                      pickupLocation: tripPickup,
                      dropLocation: tripDrop,
                      pickupDateTime: tripStart || new Date(Date.now() + 86400000).toISOString(),
                      estimatedEndAt: tripEnd || new Date(Date.now() + 90000000).toISOString(),
                      vehicleId: tripVehId || null,
                      driverId: tripDrvId || null,
                    },
                  });
                  if (res.ok) {
                    trackTransportPlanCreated({ entity: 'trip' });
                    showToast('Transport trip scheduled (conflict-verified).');
                    void loadAll();
                  } else {
                    showToast(res.error?.message || 'Trip conflict detected.', true);
                  }
                }}
                className="rounded-2xl border border-[#C6A64F]/40 bg-[#0D0D14] p-5 grid sm:grid-cols-3 gap-3"
              >
                <div className="sm:col-span-3 font-display text-lg font-semibold">Schedule Guest Transfer</div>
                <select
                  required
                  value={tripGuestId}
                  onChange={(e) => setTripGuestId(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                >
                  <option value="">Select Guest Party</option>
                  {guests.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.displayName}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={tripPickup}
                  onChange={(e) => setTripPickup(e.target.value)}
                  placeholder="Pickup Location"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                />
                <input
                  type="text"
                  required
                  value={tripDrop}
                  onChange={(e) => setTripDrop(e.target.value)}
                  placeholder="Drop Location"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                />
                <input
                  type="datetime-local"
                  required
                  value={tripStart}
                  onChange={(e) => setTripStart(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                />
                <input
                  type="datetime-local"
                  required
                  value={tripEnd}
                  onChange={(e) => setTripEnd(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                />
                <input
                  type="number"
                  min={1}
                  value={tripPax}
                  onChange={(e) => setTripPax(e.target.value)}
                  placeholder="Passengers"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                />
                <select
                  value={tripVehId}
                  onChange={(e) => setTripVehId(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                >
                  <option value="">Unassigned Vehicle</option>
                  {transport.vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationReference} (Cap {v.passengerCapacity})
                    </option>
                  ))}
                </select>
                <select
                  value={tripDrvId}
                  onChange={(e) => setTripDrvId(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                >
                  <option value="">Unassigned Driver</option>
                  {transport.drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.displayName}
                    </option>
                  ))}
                </select>
                <button type="submit" className="rounded-lg bg-[#C6A64F] font-bold text-[#050507] cursor-pointer">
                  Schedule Trip
                </button>
              </form>

              <div className="space-y-2.5">
                {transport.trips.map((tr) => (
                  <div key={tr.id} className="rounded-xl border border-white/12 bg-[#0D0D14] p-4 flex flex-wrap justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#FAF6EE]">
                        {tr.guestGroup.displayName} ({tr.passengerCount} pax) · {tr.pickupLocation} → {tr.dropLocation}
                      </div>
                      <div className="text-[11px] text-[#9E968A]">
                        {new Date(tr.pickupDateTime).toLocaleString('en-IN')} · Vehicle:{' '}
                        {tr.vehicle?.registrationReference || 'Pending'} · Driver: {tr.driver?.displayName || 'Pending'}
                      </div>
                    </div>
                    <select
                      value={tr.status}
                      onChange={async (e) => {
                        await apiRequest(`/api/events/${eventId}/transport/trips/${tr.id}`, {
                          method: 'PATCH',
                          token,
                          body: { status: e.target.value },
                        });
                        void loadAll();
                      }}
                      className="rounded-lg border border-[#C6A64F]/40 bg-[#050507] px-2.5 py-1 text-[11px] text-[#E7CA85]"
                    >
                      {['REQUESTED', 'SCHEDULED', 'DRIVER_ASSIGNED', 'ON_THE_WAY', 'PICKED_UP', 'ARRIVED', 'COMPLETED', 'CANCELLED'].map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 8: DIGITAL GUESTPASS & PARTIAL GROUP QR CHECK-IN           */}
          {/* ============================================================== */}
          {activeTab === 'checkin' && (
            <div className="space-y-6 text-xs">
              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  setScanResultMsg(null);
                  const res = await apiRequest<{
                    pass: { passReference: string; checkedInCount: number; allowedCount: number; status: string };
                    remainingAfter: number;
                  }>(`/api/events/${eventId}/checkin/scan`, {
                    method: 'POST',
                    token,
                    body: {
                      qrOrReference: scanInput,
                      arrivedCount: Number(scanArrivedCount) || 1,
                    },
                  });
                  if (res.ok && res.data) {
                    trackCheckInModuleEnabled({ mode: 'qr_scan' });
                    setScanResultMsg(
                      `Checked in! Pass ${res.data.pass.passReference}: ${res.data.pass.checkedInCount}/${res.data.pass.allowedCount} arrived (${res.data.remainingAfter} remaining).`,
                    );
                    setScanInput('');
                    void loadAll();
                  } else {
                    setScanResultMsg(res.error?.message || 'Check-in rejected.');
                    showToast(res.error?.message || 'Check-in rejected.', true);
                  }
                }}
                className="rounded-2xl border border-[#C6A64F]/50 bg-[#0D0D14] p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="font-display text-xl font-semibold text-[#FAF6EE]">
                    Staff QR Check-In Terminal (Partial Group Support)
                  </div>
                  <span className="font-mono text-[#E7CA85]">
                    {checkin.summary.totalCheckedInGuests}/{checkin.summary.uniqueConfirmedGuests} Arrived (
                    {checkin.summary.checkInRatePct}%)
                  </span>
                </div>
                <div className="grid sm:grid-cols-6 gap-2.5">
                  <input
                    type="text"
                    required
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    placeholder="Scan SVGP1|... QR payload or enter Pass Ref (SVGP-XXXX-XXXX)"
                    className="sm:col-span-4 rounded-xl border border-white/15 bg-[#050507] px-3.5 py-2.5 font-mono text-[#FAF6EE]"
                  />
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={scanArrivedCount}
                    onChange={(e) => setScanArrivedCount(e.target.value)}
                    placeholder="Arriving"
                    className="rounded-xl border border-white/15 bg-[#050507] px-3 py-2.5 font-mono text-[#FAF6EE]"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#C6A64F] font-bold text-[#050507] cursor-pointer"
                  >
                    Check In
                  </button>
                </div>
                {scanResultMsg && (
                  <div className="rounded-lg border border-emerald-400/35 bg-emerald-950/25 px-3 py-2 text-emerald-200">
                    {scanResultMsg}
                  </div>
                )}
              </form>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-2.5">
                  <h3 className="font-semibold text-[#E7CA85]">Issued Digital GuestPasses ({checkin.passes.length})</h3>
                  {checkin.passes.map((p) => (
                    <div key={p.id} className="rounded-lg bg-[#050507] p-3 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-[#E7CA85]">{p.passReference}</div>
                        <div className="text-[#FAF6EE]">{p.guestGroup.displayName}</div>
                        <div className="text-[11px] text-[#9E968A]">
                          Checked In: {p.checkedInCount}/{p.allowedCount} · {p.status}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setScanInput(p.qrPayloadSigned)}
                        className="rounded border border-[#C6A64F]/40 px-2.5 py-1 text-[10px] text-[#E7CA85] cursor-pointer"
                      >
                        Load QR
                      </button>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4 space-y-2.5">
                  <h3 className="font-semibold text-[#E7CA85]">Audited Arrival Logs ({checkin.logs.length})</h3>
                  {checkin.logs.map((l) => (
                    <div key={l.id} className="rounded-lg bg-[#050507] p-3 flex justify-between text-[11px]">
                      <span>
                        <strong>{l.pass.guestGroup.displayName}</strong> (+{l.arrivedCount}) · {l.pass.passReference}
                      </span>
                      <span className="text-[#9E968A]">{new Date(l.createdAt).toLocaleTimeString('en-IN')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 9: ROYAL HOSPITALITY VIP TASKS                             */}
          {/* ============================================================== */}
          {activeTab === 'hospitality' && (
            <div className="space-y-6 text-xs">
              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  const res = await apiRequest(`/api/events/${eventId}/hospitality`, {
                    method: 'POST',
                    token,
                    body: {
                      guestGroupId: vipGuestId,
                      taskType: vipType,
                      assignedStaff: vipStaff,
                      notes: vipNotes,
                    },
                  });
                  if (res.ok) {
                    setVipNotes('');
                    showToast('VIP hospitality task created.');
                    void loadAll();
                  }
                }}
                className="rounded-2xl border border-[#C6A64F]/40 bg-[#0D0D14] p-5 grid sm:grid-cols-4 gap-3"
              >
                <div className="sm:col-span-4 font-display text-xl font-semibold">Assign VIP Hospitality Task</div>
                <select
                  required
                  value={vipGuestId}
                  onChange={(e) => setVipGuestId(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                >
                  <option value="">Select VIP Guest</option>
                  {guests.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.displayName} ({g.vipTier})
                    </option>
                  ))}
                </select>
                <select
                  value={vipType}
                  onChange={(e) => setVipType(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                >
                  <option value="WELCOME_KIT">Welcome Kit / Hamper</option>
                  <option value="AIRPORT_RECEPTION">Airport Reception</option>
                  <option value="RESERVED_SEATING">Front-Row Seating Escort</option>
                  <option value="SPECIAL_MEAL">Special Dietary Concierge</option>
                  <option value="GIFT_HANDOVER">Return Gift Handover</option>
                </select>
                <input
                  type="text"
                  value={vipStaff}
                  onChange={(e) => setVipStaff(e.target.value)}
                  placeholder="Assigned Host/Staff"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                />
                <button type="submit" className="rounded-lg bg-[#C6A64F] font-bold text-[#050507] cursor-pointer">
                  Create Task
                </button>
                <input
                  type="text"
                  value={vipNotes}
                  onChange={(e) => setVipNotes(e.target.value)}
                  placeholder="Special instructions..."
                  className="sm:col-span-4 rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                />
              </form>

              <div className="space-y-2.5">
                {vipTasks.map((t) => (
                  <div key={t.id} className="rounded-xl border border-white/12 bg-[#0D0D14] p-4 flex flex-wrap justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#FAF6EE]">
                        {t.guestGroup.displayName} · <span className="text-[#E7CA85]">{t.taskType.replace(/_/g, ' ')}</span>
                      </div>
                      <div className="text-[11px] text-[#9E968A]">
                        Staff: {t.assignedStaff || 'Unassigned'} {t.notes ? `· ${t.notes}` : ''}
                      </div>
                    </div>
                    <select
                      value={t.status}
                      onChange={async (e) => {
                        await apiRequest(`/api/events/${eventId}/hospitality/${t.id}`, {
                          method: 'PATCH',
                          token,
                          body: { status: e.target.value },
                        });
                        void loadAll();
                      }}
                      className="rounded-lg border border-white/15 bg-[#050507] px-2.5 py-1 text-[11px] text-[#E7CA85]"
                    >
                      {['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 10: SMART BUDGET & EXPENSE INTELLIGENCE                    */}
          {/* ============================================================== */}
          {activeTab === 'budget' && budget && (
            <div className="space-y-6 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4">
                  <div className="text-[10px] uppercase text-[#9E968A]">Estimated</div>
                  <div className="font-mono text-xl font-bold text-[#FAF6EE]">{inr(budget.totalEstimatedMinor)}</div>
                </div>
                <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4">
                  <div className="text-[10px] uppercase text-[#9E968A]">Paid</div>
                  <div className="font-mono text-xl font-bold text-emerald-300">{inr(budget.totalPaidMinor)}</div>
                </div>
                <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-4">
                  <div className="text-[10px] uppercase text-[#9E968A]">Outstanding</div>
                  <div className="font-mono text-xl font-bold text-[#E7CA85]">{inr(budget.totalOutstandingMinor)}</div>
                </div>
                <div className="rounded-2xl border border-[#7251B5]/50 bg-[#141024] p-4">
                  <div className="text-[10px] uppercase text-[#E7CA85]">What-If Guest Delta</div>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      type="number"
                      value={whatIfDelta}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setWhatIfDelta(val);
                        void loadAll(val);
                      }}
                      className="w-16 rounded border border-white/20 bg-[#050507] px-2 py-1 font-mono text-[#FAF6EE]"
                    />
                    <span className="font-mono text-[11px] text-[#E7CA85]">
                      {budget.whatIfScenario.cateringImpactMinor >= 0 ? '+' : ''}
                      {inr(budget.whatIfScenario.cateringImpactMinor)}
                    </span>
                  </div>
                </div>
              </div>

              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  const res = await apiRequest(`/api/events/${eventId}/budget`, {
                    method: 'POST',
                    token,
                    body: {
                      category: expCategory,
                      description: expDesc,
                      estimatedMinor: Math.round((Number(expEstInr) || 0) * 100),
                      paidMinor: Math.round((Number(expPaidInr) || 0) * 100),
                    },
                  });
                  if (res.ok) {
                    setExpDesc('');
                    trackBudgetPlanCreated({ category: expCategory });
                    showToast('Budget expense recorded in integer paise.');
                    void loadAll();
                  }
                }}
                className="rounded-2xl border border-[#C6A64F]/40 bg-[#0D0D14] p-5 grid sm:grid-cols-5 gap-3"
              >
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                >
                  {['VENUE', 'CATERING', 'DECORATION', 'PHOTOGRAPHY', 'ACCOMMODATION', 'TRANSPORT', 'HOSPITALITY', 'GIFTS', 'MISCELLANEOUS'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="Expense Description"
                  className="sm:col-span-2 rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                />
                <input
                  type="number"
                  min={0}
                  value={expEstInr}
                  onChange={(e) => setExpEstInr(e.target.value)}
                  placeholder="Est ₹"
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={0}
                    value={expPaidInr}
                    onChange={(e) => setExpPaidInr(e.target.value)}
                    placeholder="Paid ₹"
                    className="w-24 rounded-lg border border-white/15 bg-[#050507] px-2 py-2"
                  />
                  <button type="submit" className="flex-1 rounded-lg bg-[#C6A64F] font-bold text-[#050507] cursor-pointer">
                    Add
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {budget.expenses.map((ex) => (
                  <div key={ex.id} className="rounded-xl border border-white/12 bg-[#0D0D14] p-4 flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] text-[#E7CA85] mr-2">{ex.category}</span>
                      <span className="font-semibold text-[#FAF6EE]">{ex.description}</span>
                      {ex.linkedSourceKey && (
                        <span className="ml-2 text-[10px] text-emerald-300">[Linked Auto-Sync]</span>
                      )}
                    </div>
                    <div className="font-mono space-x-3">
                      <span className="text-[#FAF6EE]">Est {inr(ex.estimatedMinor)}</span>
                      <span className="text-emerald-300">Paid {inr(ex.paidMinor)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 11: STARVNT CONNECT REMINDERS                              */}
          {/* ============================================================== */}
          {activeTab === 'communications' && (
            <div className="space-y-6 text-xs">
              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  const res = await apiRequest<{
                    personalizedMessages: typeof personalizedMsgs;
                  }>(`/api/events/${eventId}/communications`, {
                    method: 'POST',
                    token,
                    body: {
                      category: commCategory,
                      targetSegment: commSegment,
                      locale: commLocale,
                      channel: 'MANUAL_SHARE',
                      baseOrigin: window.location.origin,
                    },
                  });
                  if (res.ok && res.data) {
                    setPersonalizedMsgs(res.data.personalizedMessages || []);
                    showToast(`Prepared ${res.data.personalizedMessages.length} opt-in personalized message(s).`);
                    void loadAll();
                  }
                }}
                className="rounded-2xl border border-[#C6A64F]/40 bg-[#0D0D14] p-5 grid sm:grid-cols-4 gap-3"
              >
                <div className="sm:col-span-4 font-display text-xl font-semibold">
                  STARVNT Connect — Multilingual Personalized Reminders
                </div>
                <select
                  value={commSegment}
                  onChange={(e) => setCommSegment(e.target.value as typeof commSegment)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                >
                  <option value="PENDING_RSVP">Pending RSVPs Only</option>
                  <option value="CONFIRMED">Confirmed Guests</option>
                  <option value="VIP">VIP Guests</option>
                  <option value="ALL">All Opt-In Guests</option>
                </select>
                <select
                  value={commLocale}
                  onChange={(e) => setCommLocale(e.target.value as typeof commLocale)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                >
                  <option value="en">English (EN)</option>
                  <option value="bn">Bengali (BN)</option>
                  <option value="hi">Hindi (HI)</option>
                </select>
                <select
                  value={commCategory}
                  onChange={(e) => setCommCategory(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2"
                >
                  <option value="RSVP_REMINDER">RSVP Reminder</option>
                  <option value="VENUE_UPDATE">Venue / Schedule Update</option>
                  <option value="THANK_YOU">Thank You Note</option>
                </select>
                <button type="submit" className="rounded-lg bg-[#C6A64F] font-bold text-[#050507] cursor-pointer">
                  Generate Personalized Queue
                </button>
              </form>

              {personalizedMsgs.length > 0 && (
                <div className="rounded-2xl border border-emerald-400/35 bg-[#0D0D14] p-5 space-y-2.5">
                  <h3 className="font-semibold text-emerald-300">
                    Copy-Ready Personalized Messages ({personalizedMsgs.length} opt-in recipients)
                  </h3>
                  {personalizedMsgs.map((m) => (
                    <div key={m.guestGroupId} className="rounded-xl bg-[#050507] p-3.5 space-y-1.5">
                      <div className="flex justify-between">
                        <strong className="text-[#E7CA85]">{m.displayName}</strong>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(m.message);
                            showToast(`Copied message for ${m.displayName}.`);
                          }}
                          className="inline-flex items-center gap-1 text-[#E7CA85] hover:underline cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Copy Message</span>
                        </button>
                      </div>
                      <p className="text-[#D6CFC3] leading-relaxed">{m.message}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                {commJobs.map((j) => (
                  <div key={j.id} className="rounded-xl border border-white/12 bg-[#0D0D14] p-3.5 flex justify-between">
                    <div>
                      <span className="font-semibold text-[#FAF6EE]">
                        {j.category} · {j.targetSegment} ({j.locale.toUpperCase()})
                      </span>
                      <div className="text-[11px] text-[#9E968A]">
                        {j.recipientCount} recipients · {j.providerNote}
                      </div>
                    </div>
                    <span className="font-mono text-[#E7CA85]">{j.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 12: REPORTS & FORMULA-SAFE UTF-8 BOM EXPORTS               */}
          {/* ============================================================== */}
          {activeTab === 'reports' && (
            <div className="rounded-2xl border border-white/12 bg-[#0D0D14] p-6 space-y-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                  Reports Center (UTF-8 BOM Formula-Safe CSV)
                </h2>
                <p className="text-xs text-[#9E968A] mt-1">
                  Every export protects Excel &amp; Google Sheets against formula injection while preserving Bengali &amp; Hindi Unicode characters.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {[
                  { key: 'master_guests', label: 'Master Guest & RSVP Report' },
                  { key: 'catering_food', label: 'Catering & Meal Sessions Report' },
                  { key: 'seating_plan', label: 'Seating Chart & Table Assignments' },
                  { key: 'accommodation', label: 'Hotel & Room Allocation Sheet' },
                  { key: 'transport', label: 'Transport & Pickup Manifest' },
                  { key: 'budget', label: 'Budget & Expense Ledger' },
                ].map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => void downloadCsvReport(r.key)}
                    className="min-h-[56px] rounded-xl border border-[#C6A64F]/40 bg-[#050507] p-4 flex items-center justify-between text-left hover:border-[#E7CA85] cursor-pointer"
                  >
                    <span className="font-semibold text-[#FAF6EE]">{r.label}</span>
                    <Download className="h-4 w-4 text-[#E7CA85] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Mobile 5-Tab Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 lg:hidden border-t border-white/15 bg-[#050507]/95 backdrop-blur grid grid-cols-5 text-[10px] font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`py-2.5 flex flex-col items-center gap-1 ${activeTab === 'overview' ? 'text-[#E7CA85]' : 'text-[#9E968A]'}`}
        >
          <LayoutGrid className="h-4 w-4" />
          <span>Overview</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('guests')}
          className={`py-2.5 flex flex-col items-center gap-1 ${activeTab === 'guests' ? 'text-[#E7CA85]' : 'text-[#9E968A]'}`}
        >
          <Users className="h-4 w-4" />
          <span>Guests</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('checkin')}
          className={`py-2.5 flex flex-col items-center gap-1 ${activeTab === 'checkin' ? 'text-[#E7CA85]' : 'text-[#9E968A]'}`}
        >
          <QrCode className="h-4 w-4" />
          <span>Operations</span>
        </button>
        <button
          type="button"
          onClick={() => setAuraOpen(true)}
          className="py-2.5 flex flex-col items-center gap-1 text-[#C4B5FD]"
        >
          <Bot className="h-4 w-4" />
          <span>Aura+ AI</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`py-2.5 flex flex-col items-center gap-1 ${activeTab === 'reports' ? 'text-[#E7CA85]' : 'text-[#9E968A]'}`}
        >
          <Download className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Persistent Grounded Aura+ Event Intelligence Drawer */}
      {auraOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex justify-end">
          <div className="w-full max-w-md bg-[#0A0A0F] border-l border-[#7251B5]/50 h-full flex flex-col">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-[#E7CA85]" />
                <div>
                  <div className="text-xs font-bold text-[#FAF6EE]">Aura+ Event Intelligence</div>
                  <div className="text-[10px] text-[#BDB5AA]">Grounded in live authorized event data</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuraOpen(false)}
                className="p-1.5 rounded-lg border border-white/15 text-[#CFC7B9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Summarize confirmed guests & catering plates',
                  'How many vegetarian & allergy guests do we have?',
                  'Show seating & operational readiness gaps',
                  'What is our paid vs outstanding budget?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void askAura(q)}
                    className="rounded-lg border border-[#7251B5]/40 bg-[#141024] px-2.5 py-1.5 text-[11px] text-[#E7CA85] text-left cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {auraMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl p-3 leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#C6A64F]/20 border border-[#C6A64F]/40 ml-8 text-[#FAF6EE]'
                      : 'bg-[#12121C] border border-white/10 mr-4 text-[#D6CFC3]'
                  }`}
                >
                  {m.text}
                </div>
              ))}

              {readiness.length > 0 && (
                <div className="rounded-xl border border-[#C6A64F]/35 bg-[#121015] p-3 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#E7CA85]">
                    Event Readiness Checklist
                  </div>
                  {readiness.map((r, idx) => (
                    <div key={idx} className="text-[11px]">
                      <strong className={r.status === 'READY' ? 'text-emerald-300' : 'text-amber-300'}>
                        [{r.status}]
                      </strong>{' '}
                      <span className="text-[#FAF6EE]">{r.area}:</span> {r.detail}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                void askAura(auraInput);
              }}
              className="p-3 border-t border-white/10 flex gap-2"
            >
              <input
                type="text"
                value={auraInput}
                onChange={(e) => setAuraInput(e.target.value)}
                placeholder="Ask Aura+ about guests, food, seating, budget..."
                className="flex-1 rounded-xl border border-white/15 bg-[#050507] px-3 py-2 text-xs text-[#FAF6EE]"
              />
              <button
                type="submit"
                disabled={auraBusy}
                className="rounded-xl bg-[#C6A64F] px-3.5 text-[#050507] font-bold cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
