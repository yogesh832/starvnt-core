import AdminDialog from './AdminDialog.jsx';
import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { adminApi } from '../../lib/api.js';
import Icon from '../../components/Icon.jsx';
import { StatusChip } from '../../components/ui.jsx';
import EventWorkspace from './EventWorkspace.jsx';
import CouponModal from './CouponModal.jsx';
import BookingDetailModal from './BookingDetailModal.jsx';
import VendorKycModal from './VendorKycModal.jsx';
import { couponStatus } from './couponStatus.js';
import {
  VendorEditModal,
  CustomerEditModal,
  UserRestrictModal,
  UserFlagModal,
  ConfirmDeleteModal,
} from './UserActionModals.jsx';
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminStatCard, AdminTableSkeleton } from './adminUi.jsx';

/**
 * Generic Core module table screen (Customers / Vendors / Events / Bookings /
 * Payments / Operations / Reports / Settings) matching the Complete Screen
 * Set layout: search + add button, status tabs + filters, data table with
 * status chips, pagination. 
 * 
 * Uses dummy structure by default, but fetches real API data when available.
 */
const MODULE_DATA = {
  customers: {
    title: 'Customers', add: null,
    tabs: ['All', 'Active', 'Flagged', 'Suspended', 'Inactive'], filters: [],
    columns: ['Customer', 'Phone', 'Email', 'Status'],
    rows: [],
    total: 0, pages: 1,
  },
  vendors: {
    title: 'Vendors', add: null,
    tabs: ['All', 'Verified', 'Pending', 'Manual Review', 'Flagged', 'Suspended', 'Rejected'], filters: [],
    columns: ['Business', 'Contact', 'Category', 'Location', 'KYC', 'Status'],
    rows: [],
    total: 0, pages: 1,
  },
  events: {
    title: 'Events', add: null,
    tabs: ['All', 'Draft', 'Planning', 'Confirmed', 'In Progress', 'Completed', 'Cancelled'], filters: [],
    columns: ['Event Name', 'Customer', 'Date', 'Location', 'Status'],
    rows: [],
    total: 0, pages: 1,
  },
  bookings: {
    title: 'Bookings', add: null,
    tabs: ['All', 'Pending', 'Confirmed', 'In Progress', 'Completed', 'Disputed'], filters: [],
    columns: ['Reference', 'Customer', 'Vendor', 'Service', 'Date & City', 'Amount', 'Payment', 'Execution', 'Settlement'],
    rows: [],
    total: 0, pages: 1,
  },
  payments: {
    title: 'Payments & Settlements', add: null,
    tabs: ['Customer Payments', 'Vendor Settlements', 'Refunds', 'Pending Approvals'], filters: [],
    stats: [
      { label: 'Total Collected', value: '₹0', foot: '0% this month', iconBg: 'bg-primary-soft text-primary', icon: 'payments' },
      { label: 'Held Balance', value: '₹0', foot: 'Awaiting settlement', iconBg: 'bg-orange-50 text-orange-500', icon: 'wallet' },
      { label: 'Released to Vendors', value: '₹0', foot: '0% this month', iconBg: 'bg-emerald-50 text-emerald-600', icon: 'trend' },
    ],
    columns: ['Reference', 'Party', 'Amount', 'Status', 'Date'],
    rows: [],
    total: 0, pages: 1,
  },
  operations: {
    title: 'Automation & Operations', add: '+ Create Rule',
    tabs: ['Workflows', 'Queue', 'Logs', 'Retry', 'Alerts'], filters: [],
    columns: ['Event', 'Trigger', 'Status', 'Last Run'],
    rows: [],
    total: 0, pages: 1,
  },
  automation: {
    title: 'Automation', add: null,
    tabs: ['All', 'Pending', 'Processing', 'Completed', 'Dead Letter'], filters: [],
    columns: ['Event Type', 'Aggregate', 'Status', 'Attempts', 'Next Run'],
    rows: [],
    total: 0, pages: 1,
  },
  reports: {
    title: 'Reports & Analytics', add: '⇩ Export',
    tabs: [], filters: ['Last 30 Days', 'All Event Types'],
    statRow: [
      ['0', 'New Customers', '0%'], ['0', 'Bookings', '0%'],
      ['₹0', 'Revenue', '0%'], ['0/5', 'Avg Rating', '0'],
    ],
    columns: ['Report', 'Period', 'Generated', 'Status'],
    rows: [],
    total: 0, pages: 1,
  },

  coupons: {
    title: 'Coupons', add: '+ Add Coupon',
    tabs: ['All', 'Active', 'Expired'], filters: [],
    columns: ['Code', 'Type', 'Value', 'Min Order', 'Valid Until', 'Usage', 'Status'],
    rows: [],
    total: 0, pages: 1,
  },
  settings: {
    title: 'Settings', add: null, tabs: [], filters: [],
    columns: ['Setting', 'Value', 'Updated'],
    rows: [],
    total: 0, pages: 1,
  },
};

function adminEventStatusLabel(status) {
  const labels = {
    draft: 'Draft',
    planning: 'Planning',
    booked: 'Confirmed',
    in_progress: 'In Progress',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };
  return labels[status] || status || 'Draft';
}

function SettingEditModal({ setting, onClose, onSaved }) {
  const [value, setValue] = useState(setting?.value || '');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await adminApi.call(`/settings/${encodeURIComponent(setting.key)}`, {
        method: 'PUT',
        body: { value, reason },
      });
      onSaved?.();
    } catch (err) {
      setError(err.data?.error || err.message || 'Could not update setting.');
    } finally {
      setSaving(false);
    }
  }

  if (!setting) return null;
  return (
    <AdminDialog label="Edit setting" size="md" onClose={onClose} busy={saving}>
      <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-extrabold text-navy">Edit Setting</h3>
            <p className="text-xs text-muted">{setting.label || setting.key}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-lavender hover:text-navy">
            <Icon name="close" size={16} />
          </button>
        </div>
        {error && <div className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div>}
        <label className="block text-xs font-extrabold text-muted">
          Value
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm font-semibold text-navy outline-none focus:border-primary"
            autoFocus
          />
        </label>
        <label className="mt-3 block text-xs font-extrabold text-muted">
          Reason
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1.5 min-h-[82px] w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-navy outline-none focus:border-primary"
            placeholder="Why is this setting changing?"
          />
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm font-bold text-muted hover:bg-lavender">
            Cancel
          </button>
          <button disabled={saving} className="rounded-xl bg-primary px-4 py-2 text-sm font-extrabold text-white hover:bg-primary-dark disabled:opacity-60">
            {saving ? 'Saving...' : 'Save Setting'}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}

export default function ModuleTable({ kind, embedded = false }) {
  const navigate = useNavigate();
  const m = MODULE_DATA[kind];
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || '';
  const urlTab = searchParams.get('tab') || '';

  const [tab, setTab] = useState(urlTab || m.tabs[0] || '');
  const [search, setSearch] = useState(urlSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(urlSearch);

  const [selectedEventWorkspace, setSelectedEventWorkspace] = useState(null);
  const [selectedVendorForKyc, setSelectedVendorForKyc] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // User Actions (Vendors & Customers)
  const [editModalTarget, setEditModalTarget] = useState(null); // { item, type: 'vendor' | 'customer' }
  const [restrictModalTarget, setRestrictModalTarget] = useState(null);
  const [flagModalTarget, setFlagModalTarget] = useState(null);
  const [deleteModalTarget, setDeleteModalTarget] = useState(null);

  // Bookings-specific filters and modals
  const [selectedBookingForDetail, setSelectedBookingForDetail] = useState(null);
  const [bookingVendorFilter, setBookingVendorFilter] = useState('All');
  const [bookingCategoryFilter, setBookingCategoryFilter] = useState('All');
  const [bookingCityFilter, setBookingCityFilter] = useState('All');
  const [bookingMeta, setBookingMeta] = useState({
    vendorsList: [],
    categoriesList: [],
    citiesList: [],
    stats: null,
  });
  const [paymentMeta, setPaymentMeta] = useState({ stats: null, definitions: null });
  const [reportMeta, setReportMeta] = useState({ metrics: null, definitions: null });
  const [automationMeta, setAutomationMeta] = useState({ stats: null });
  const [settingEditTarget, setSettingEditTarget] = useState(null);
  const [forceActivatingId, setForceActivatingId] = useState(null);

  const [apiData, setApiData] = useState({ rows: [], total: 0, pages: 1, raw: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const limit = 10;

  // Sync debounced search query and reflect into URL search param
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (search.trim()) {
          next.set('search', search.trim());
        } else {
          next.delete('search');
        }
        return next;
      }, { replace: true });
    }, 250);
    return () => clearTimeout(timer);
  }, [search, setSearchParams]);

  // Keep search in sync if URL search param changes from topbar or navigation
  useEffect(() => {
    if (urlSearch !== search) {
      setSearch(urlSearch);
      setDebouncedSearch(urlSearch);
      setPage(1);
    }
  }, [urlSearch]);

  function handleTabChange(t) {
    setTab(t);
    setPage(1);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (t && t !== 'All') {
        next.set('tab', t);
      } else {
        next.delete('tab');
      }
      return next;
    }, { replace: true });
  }

  async function handleVendorVerification(vendor, approved) {
    if (!vendor?._id) return;
    setSelectedVendorForKyc(vendor);
  }

  async function handleForceActivate(vendor, activate) {
    if (!vendor?._id) return;
    const id = vendor._id;
    const label = activate ? 'Force Activate' : 'Force Deactivate';
    const reason = activate ? 'Force-activated by Super Admin via admin panel.' : 'Force-deactivated by Super Admin via admin panel.';
    if (!window.confirm(`${label} "${vendor.businessName || 'this vendor'}"?\n\nThis ${activate ? 'makes the vendor visible on the customer dashboard' : 'hides the vendor from the customer dashboard'} immediately.`)) return;
    setForceActivatingId(id);
    try {
      await adminApi.call(`/external-users/organizations/${id}/force-activate`, {
        method: 'POST',
        body: { activate, reason },
      });
      setReloadKey((k) => k + 1);
    } catch (e) {
      setError(e.data?.message || e.message || `${label} failed.`);
    } finally {
      setForceActivatingId(null);
    }
  }

  async function handleApprovalAction(approval, action) {
    if (!approval?.id) return;
    const label = action === 'approve' ? 'approve' : 'reject';
    const reason = window.prompt(`${label === 'approve' ? 'Approve' : 'Reject'} this settlement approval request? Add a note:`);
    if (reason == null) return;
    try {
      setLoading(true);
      await adminApi.call(`/operations/approvals/${approval.id}/${label}`, {
        method: 'POST',
        body: { reason: reason.trim() || `${label}d from Payments panel` },
      });
      setReloadKey((k) => k + 1);
    } catch (e) {
      setError(e.message || `Failed to ${label} approval`);
    } finally {
      setLoading(false);
    }
  }

  async function handleReportExport() {
    try {
      const res = await adminApi.raw('/reports/summary/export.csv', { method: 'GET' });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'starvnt-report-summary.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.data?.error || err.message || 'Failed to export report.');
    }
  }

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError('');

    const searchParam = debouncedSearch.trim() ? `&search=${encodeURIComponent(debouncedSearch.trim())}` : '';
    const tabParam = tab && tab !== 'All' ? `&tab=${encodeURIComponent(tab)}` : '';
    const skip = (page - 1) * limit;

    let endpoint = '';
    if (kind === 'vendors') {
      endpoint = `/external-users/organizations?limit=${limit}&skip=${skip}${searchParam}${tabParam}`;
    } else if (kind === 'customers') {
      endpoint = `/external-users/customers?limit=${limit}&skip=${skip}${searchParam}${tabParam}`;
    } else if (kind === 'bookings') {
      const vParam = bookingVendorFilter && bookingVendorFilter !== 'All' ? `&vendorId=${encodeURIComponent(bookingVendorFilter)}` : '';
      const cParam = bookingCategoryFilter && bookingCategoryFilter !== 'All' ? `&category=${encodeURIComponent(bookingCategoryFilter)}` : '';
      const cityParam = bookingCityFilter && bookingCityFilter !== 'All' ? `&city=${encodeURIComponent(bookingCityFilter)}` : '';
      endpoint = `/operations/bookings?limit=${limit}&skip=${skip}${searchParam}${tabParam}${vParam}${cParam}${cityParam}`;
    } else if (kind === 'events') {
      endpoint = `/events?limit=${limit}&skip=${skip}${searchParam}${tabParam}`;
    } else if (kind === 'coupons') {
      endpoint = `/coupons?limit=${limit}&skip=${skip}${searchParam}${tabParam}`;
    } else if (kind === 'automation') {
      const statusParam = tab && tab !== 'All'
        ? `&status=${encodeURIComponent(tab === 'Dead Letter' ? 'DEAD_LETTER' : tab.toUpperCase().replace(/\s+/g, '_'))}`
        : '';
      endpoint = `/automation/outbox?limit=${limit}${statusParam}`;
    } else if (kind === 'payments') {
      endpoint = tab === 'Pending Approvals'
        ? `/operations/approvals?status=PENDING&limit=${limit}`
        : `/operations/finance-summary?limit=${limit}&skip=${skip}${tabParam}`;
    } else if (kind === 'settings') {
      endpoint = '/settings';
    } else if (kind === 'reports') {
      endpoint = '/reports/summary';
    }

    if (endpoint) {
      adminApi.call(endpoint)
        .then(res => {
          if (!isMounted || !res.ok) return;
          let mappedRows = [];
          let totalItems = res.total ?? res.count ?? 0;

          if (kind === 'coupons' && res.coupons) {
            mappedRows = res.coupons.map(c => [
              c.code,
              c.discountType,
              c.discountValue,
              '₹' + (c.minOrderAmount || 0),
              c.validUntil ? new Date(c.validUntil).toLocaleDateString() : 'Never',
              `${c.usageCount || 0} / ${c.usageLimit || '∞'}`,
              couponStatus(c),
            ]);
          }
          if (kind === 'automation' && res.events) {
            adminApi.call('/automation/stats').then((statsRes) => {
              if (isMounted) setAutomationMeta({ stats: statsRes.stats || null });
            }).catch(() => {
              if (isMounted) setAutomationMeta({ stats: null });
            });
            totalItems = res.total ?? res.count ?? res.events.length;
            mappedRows = res.events.map((evt) => [
              evt.eventType || evt.type || 'Outbox Event',
              evt.aggregateId || evt.aggregateType || '—',
              evt.status || 'PENDING',
              String(evt.attempts ?? 0),
              evt.nextRunAt ? new Date(evt.nextRunAt).toLocaleString() : '—',
            ]);
          }
          if (kind === 'payments' && res.approvals) {
            totalItems = res.approvals.length;
            mappedRows = res.approvals.map((approval) => [
              `${approval.type === 'REFUND' ? 'Refund' : 'Settlement'} ${approval.id.slice(-8).toUpperCase()}`,
              approval.requestedByEmail || 'Admin',
              approval.payload?.transactionReference || approval.payload?.reference || '—',
              approval.status || 'PENDING',
              approval.createdAt ? new Date(approval.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—',
            ]);
          }
          if (kind === 'payments' && res.rows) {
            setPaymentMeta({ stats: res.stats || null, definitions: res.definitions || null });
            totalItems = res.total ?? res.count ?? res.rows.length;
            mappedRows = res.rows.map((row) => [
              row.reference || row.id || '—',
              row.party || '—',
              `₹${Number(row.amount || 0).toLocaleString('en-IN')}`,
              row.status || '—',
              row.date ? new Date(row.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—',
            ]);
          }
          if (kind === 'settings' && res.settings) {
            totalItems = res.settings.length;
            mappedRows = res.settings.map((setting) => [
              setting.label || setting.key,
              setting.value || '—',
              setting.updatedAt ? new Date(setting.updatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—',
            ]);
          }
          if (kind === 'reports' && res.metrics) {
            setReportMeta({ metrics: res.metrics, definitions: res.definitions || null });
            totalItems = res.rows?.length || 0;
            mappedRows = (res.rows || []).map((row) => [
              row.report,
              row.period,
              row.generatedAt ? new Date(row.generatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—',
              row.status,
            ]);
          }
          if (kind === 'bookings' && res.bookings) {
            if (res.vendorsList || res.categoriesList || res.citiesList || res.stats) {
              setBookingMeta({
                vendorsList: res.vendorsList || [],
                categoriesList: res.categoriesList || [],
                citiesList: res.citiesList || [],
                stats: res.stats || null,
              });
            }
            mappedRows = res.bookings.map(b => [
              b.bookingReference || b.bookingId || b._id?.slice(-8) || '—',
              b.customerName || 'Customer',
              b.vendorName || b.vendor?.name || 'Vendor',
              `${b.serviceName || b.serviceType || 'Service'}${b.category ? ` (${b.category})` : ''}`,
              `${b.eventDate ? new Date(b.eventDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date TBD'}${b.serviceLocation?.city ? ` · ${b.serviceLocation.city}` : ''}`,
              '₹' + Number(b.totalAmount || 0).toLocaleString('en-IN'),
              b.paymentStatus || 'PENDING',
              b.executionStatus || 'NOT_STARTED',
              b.settlementStatus || 'NOT_ELIGIBLE',
            ]);
          }
          if (kind === 'vendors' && res.organizations) {
            mappedRows = res.organizations.map((v) => {
              const isRestricted = v.isRestricted || v.status === 'SUSPENDED';
              const isFlagged = v.isFlagged;
              let statusDisplay = v.status || 'PENDING';
              if (isFlagged) statusDisplay = 'Flagged';
              else if (isRestricted) statusDisplay = 'Suspended';

              const contact = v.owner
                ? `${v.owner.fullName || ''}${v.phone || v.owner.phone ? ` · ${v.phone || v.owner.phone}` : ''}`
                : (v.phone || '—');

              return [
                v.businessName || '—',
                contact,
                v.category || '—',
                v.location || '—',
                v.verification?.isVerified ? 'Verified' : 'Pending',
                statusDisplay,
              ];
            });
          }
          if (kind === 'events' && res.events) {
            mappedRows = res.events.map(e => [
              e.displayTitle || e.title || 'Event',
              e.customerName || e.customer?.fullName || e.customerEmail || 'Customer',
              e.eventDate ? new Date(`${e.eventDate}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date TBD',
              e.locationLabel || e.city || 'Location not set',
              adminEventStatusLabel(e.status),
            ]);
          }
          if (kind === 'customers' && res.customers) {
            mappedRows = res.customers.map((cu) => {
              const isRestricted = cu.isRestricted || cu.status === 'SUSPENDED';
              const isFlagged = cu.isFlagged;
              let statusDisplay = cu.status || 'ACTIVE';
              if (isFlagged) statusDisplay = 'Flagged';
              else if (isRestricted) statusDisplay = 'Suspended';

              return [
                cu.fullName || '—',
                cu.phone || '—',
                cu.email || '—',
                statusDisplay,
              ];
            });
          }
          setApiData({
            rows: mappedRows,
            raw: res.organizations || res.coupons || res.bookings || res.events || res.customers || res.settings || res.users || res.approvals || res.rows || [],
            total: totalItems,
            pages: Math.ceil(totalItems / limit) || 1,
          });
        })
        .catch((err) => {
          if (!isMounted) return;
          setError(err.data?.error || err.message || `Failed to load ${m.title.toLowerCase()}.`);
          setApiData({ rows: [], total: 0, pages: 1, raw: [] });
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });
    } else {
      // Fallback for mock/unimplemented API endpoints
      let rows = m.rows;
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.trim().toLowerCase();
        rows = rows.filter(r => r.some(cell => String(cell).toLowerCase().includes(q)));
      }
      setApiData({ rows, total: rows.length, pages: Math.ceil(rows.length / limit) || 1, raw: [] });
      setLoading(false);
    }

    return () => { isMounted = false; };
  }, [kind, page, tab, debouncedSearch, bookingVendorFilter, bookingCategoryFilter, bookingCityFilter, reloadKey]);

  if (kind === 'events' && selectedEventWorkspace) {
    return <EventWorkspace event={selectedEventWorkspace} onBack={() => setSelectedEventWorkspace(null)} />;
  }

  const isServerFiltered = ['vendors', 'customers', 'coupons', 'bookings', 'payments', 'settings'].includes(kind);
  const filteredRows = (!isServerFiltered && debouncedSearch.trim())
    ? apiData.rows.filter((row) =>
        row.some((cell) => String(cell).toLowerCase().includes(debouncedSearch.trim().toLowerCase()))
      )
    : apiData.rows;

  const currentRows = filteredRows;
  const currentTotal = (!isServerFiltered && debouncedSearch.trim()) ? filteredRows.length : apiData.total;
  const currentPages = (!isServerFiltered && debouncedSearch.trim()) ? Math.ceil(filteredRows.length / limit) || 1 : apiData.pages;
  const tableMinWidth = kind === 'bookings' ? 'min-w-[1120px]' : kind === 'vendors' ? 'min-w-[880px]' : 'min-w-[760px]';
  const hasRows = currentRows.length > 0;
  const loadingFresh = loading && !hasRows;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={m.title}
        description={kind === 'bookings'
          ? 'Track booking value, payment verification, execution progress, and settlement readiness.'
          : 'Review, search, filter, and manage platform records from one admin workspace.'}
        meta={currentTotal ? `${currentTotal.toLocaleString('en-IN')} records` : undefined}
        searchValue={search}
        onSearchChange={setSearch}
        onClearSearch={() => setSearch('')}
        searchPlaceholder={`Search ${m.title.toLowerCase()}...`}
        action={m.add ? (
          <button
            onClick={() => {
              if (kind === 'coupons') setShowAddModal(true);
              if (kind === 'reports') handleReportExport();
            }}
            className="rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-extrabold px-4 py-2.5 transition whitespace-nowrap"
          >
            {m.add}
          </button>
        ) : null}
      />

      {/* Bookings KPI Stats Cards */}
      {kind === 'bookings' && bookingMeta.stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
          <AdminStatCard icon="wallet" value={`₹${Number(bookingMeta.stats.totalGmv || 0).toLocaleString('en-IN')}`} label="Platform GMV" tone="primary" />
          <AdminStatCard icon="bookings" value={bookingMeta.stats.totalBookings || 0} label="Total Bookings" tone="blue" />
          <AdminStatCard icon="operations" value={bookingMeta.stats.inProgressCount || 0} label="In Progress" tone="violet" />
          <AdminStatCard icon="check" value={bookingMeta.stats.completedCount || 0} label="Completed" tone="emerald" />
          <AdminStatCard icon="payments" value={bookingMeta.stats.pendingPaymentCount || 0} label="Pending Payment" tone="amber" />
        </div>
      )}

      {kind === 'automation' && automationMeta.stats && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
          <AdminStatCard icon="automation" value={automationMeta.stats.pending || 0} label="Pending" foot={automationMeta.stats.oldestPending?.nextRunAt ? `Oldest: ${new Date(automationMeta.stats.oldestPending.nextRunAt).toLocaleString('en-IN')}` : 'No pending jobs'} tone="amber" />
          <AdminStatCard icon="operations" value={automationMeta.stats.processing || 0} label="Processing" foot="Currently locked" tone="blue" />
          <AdminStatCard icon="check" value={automationMeta.stats.completed || 0} label="Completed" foot="Outbox history" tone="emerald" />
          <AdminStatCard icon="flag" value={(automationMeta.stats.failed || 0) + (automationMeta.stats.deadLetter || 0)} label="Failures" foot={`${automationMeta.stats.deadLetter || 0} dead letter`} tone="rose" />
          <AdminStatCard icon="settings" value={(automationMeta.stats.workers || []).filter((w) => w.healthy).length} label="Healthy Workers" foot={`${(automationMeta.stats.workers || []).length} configured`} tone="violet" />
        </div>
      )}

      {/* Payments-style stat row */}
      {kind === 'payments' && paymentMeta.stats ? (
        <div className="space-y-3">
          <div className="admin-metric-grid gap-3.5">
            <AdminStatCard icon="payments" value={`₹${Number(paymentMeta.stats.totalCollected || 0).toLocaleString('en-IN')}`} label="Total Collected" foot={`${paymentMeta.stats.totalCollectedCount || 0} verified payments`} />
            <AdminStatCard icon="wallet" value={`₹${Number(paymentMeta.stats.heldBalance || 0).toLocaleString('en-IN')}`} label="Held Balance" foot={`${paymentMeta.stats.heldBookingCount || 0} confirmed bookings`} />
            <AdminStatCard icon="trend" value={`₹${Number(paymentMeta.stats.releasedToVendors || 0).toLocaleString('en-IN')}`} label="Released to Vendors" foot={`${paymentMeta.stats.releasedSettlementCount || 0} ledger releases`} />
            <AdminStatCard icon="payments" value={`₹${Number(paymentMeta.stats.refunds || 0).toLocaleString('en-IN')}`} label="Refunds" foot={`${paymentMeta.stats.refundCount || 0} ledger refunds`} />
            <AdminStatCard icon="wallet" value={`₹${Number(paymentMeta.stats.bookingGmv || 0).toLocaleString('en-IN')}`} label="Booking GMV" foot={`${paymentMeta.stats.bookingCount || 0} confirmed bookings`} />
          </div>
          {paymentMeta.definitions && (
            <div className="rounded-2xl border border-amber-100 bg-amber-50/70 px-4 py-3 text-[11px] text-amber-900">
              GMV, collections, held balance, refunds and settlement releases are separate sources. Failed APIs are shown as errors, not zero values.
            </div>
          )}
        </div>
      ) : m.stats && (
        <div className="admin-metric-grid gap-3.5">
          {m.stats.map((s) => (
            <AdminStatCard key={s.label} icon={s.icon} value={s.value} label={s.label} foot={s.foot} />
          ))}
        </div>
      )}
      {m.statRow && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {(kind === 'reports' && reportMeta.metrics ? [
            [reportMeta.metrics.newCustomers, 'New Customers', 'Last 30 Days'],
            [reportMeta.metrics.bookings, 'Bookings', 'Last 30 Days'],
            [`₹${Number(reportMeta.metrics.revenue || 0).toLocaleString('en-IN')}`, 'Revenue', `${reportMeta.metrics.revenueEntries || 0} ledger entries`],
            [reportMeta.metrics.averageRating === null ? 'No reviews yet' : `${Number(reportMeta.metrics.averageRating).toFixed(1)}/5`, 'Avg Rating', `${reportMeta.metrics.ratingCount || 0} reviews`],
          ] : m.statRow).map(([v, l, d]) => (
            <div key={l} className="bg-white rounded-2xl p-4 shadow-sm">
              <div className="text-xl font-extrabold">{v}</div>
              <div className="text-xs text-muted">{l}</div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">{d}</div>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      {(m.tabs.length > 0 || m.filters.length > 0) && (
        <div role="group" aria-label={`${m.title} filters`} className="flex flex-wrap items-center gap-2 pb-1">
          {m.tabs.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => handleTabChange(t)}
              className={`min-h-10 text-xs font-semibold rounded-full px-3.5 py-1.5 transition cursor-pointer ${
                tab === t ? 'bg-primary text-white' : 'bg-white text-ink/60 hover:bg-primary-soft hover:text-primary'
              }`}
            >
              {t}
            </button>
          ))}
          {m.filters.map((f) => (
            <span
              key={f}
              className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium bg-white rounded-full px-3.5 py-1.5 text-ink/60"
            >
              <span>{f}</span>
            </span>
          ))}
        </div>
      )}

      {/* Bookings Dedicated Multi-Filter Bar (Vendor-to-Vendor, Category, City, Reset) */}
      {kind === 'bookings' && (
        <div className="flex flex-wrap items-center gap-2.5 bg-white p-3 rounded-2xl shadow-sm border border-gray-100">
          <div className="text-xs font-bold text-navy flex items-center gap-1.5 mr-1">
            <Icon name="search" size={13} className="text-primary" />
            <span>Filters:</span>
          </div>

          {/* Vendor Filter Dropdown */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs">
            <span className="text-muted font-medium">Vendor:</span>
            <select
              value={bookingVendorFilter}
              onChange={(e) => {
                setBookingVendorFilter(e.target.value);
                setPage(1);
              }}
              className="bg-transparent font-semibold text-navy outline-none cursor-pointer max-w-[170px] truncate"
            >
              <option value="All">All Vendors</option>
              {bookingMeta.vendorsList.map((v) => (
                <option key={v.id || v.name} value={v.id || v.name}>
                  {v.name} ({v.count})
                </option>
              ))}
            </select>
          </div>

          {/* Category Filter Dropdown */}
          {bookingMeta.categoriesList.length > 0 && (
            <div className="flex items-center gap-1.5 bg-slate-50 border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs">
              <span className="text-muted font-medium">Category:</span>
              <select
                value={bookingCategoryFilter}
                onChange={(e) => {
                  setBookingCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent font-semibold text-navy outline-none cursor-pointer max-w-[140px] truncate"
              >
                <option value="All">All Categories</option>
                {bookingMeta.categoriesList.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* City Filter Dropdown */}
          {bookingMeta.citiesList.length > 0 && (
            <div className="flex items-center gap-1.5 bg-slate-50 border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs">
              <span className="text-muted font-medium">City:</span>
              <select
                value={bookingCityFilter}
                onChange={(e) => {
                  setBookingCityFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-transparent font-semibold text-navy outline-none cursor-pointer max-w-[130px] truncate"
              >
                <option value="All">All Cities</option>
                {bookingMeta.citiesList.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Clear all filters */}
          {(bookingVendorFilter !== 'All' || bookingCategoryFilter !== 'All' || bookingCityFilter !== 'All' || search || (tab && tab !== 'All')) && (
            <button
              type="button"
              onClick={() => {
                setBookingVendorFilter('All');
                setBookingCategoryFilter('All');
                setBookingCityFilter('All');
                setSearch('');
                setDebouncedSearch('');
                handleTabChange('All');
              }}
              className="ml-auto text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl px-2.5 py-1 transition cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      )}

      {/* Table */}
      {error ? (
        <AdminErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : (
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden relative min-h-[260px] border border-white/80">
          {loading && hasRows ? (
            <div className="absolute left-0 right-0 top-0 z-10 h-1 overflow-hidden bg-primary-soft">
              <div className="h-full w-1/3 animate-pulse bg-primary" />
            </div>
          ) : null}
          {loadingFresh ? (
            <AdminTableSkeleton columns={Math.min(m.columns.length + 1, 7)} rows={7} />
          ) : hasRows ? (
            <div className="admin-table-scroll" tabIndex={0} role="region" aria-label={`${m.title} table`}>
              <table className={`w-full text-[13px] ${tableMinWidth}`}>
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wider text-muted border-b border-gray-100 bg-slate-50/80">
                    {m.columns.map((c) => (
                      <th key={c} className="px-4 py-3 font-extrabold">{c}</th>
                    ))}
                    <th className="px-4 py-3 font-extrabold text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {currentRows.map((row, i) => (
                    <tr
                      key={i}
                      onClick={() => {
                        if (kind === 'events') setSelectedEventWorkspace(apiData.raw?.[i] || { displayTitle: row[0] });
                        if (kind === 'bookings' && apiData.raw?.[i]) setSelectedBookingForDetail(apiData.raw[i]);
                        if (kind === 'vendors' && apiData.raw?.[i]) setSelectedVendorForKyc(apiData.raw[i]);
                      }}
                      className={`border-b border-gray-50 last:border-0 hover:bg-lavender/40 transition ${
                        ['events', 'bookings', 'vendors'].includes(kind) ? 'cursor-pointer' : ''
                      }`}
                    >
                      {row.map((cell, j) => (
                        <td key={j} className="px-4 py-4 align-top">
                          {typeof cell === 'string' && [
                            'Active','ACTIVE','Verified','VERIFIED','Confirmed','Completed','Planning','Pending','PENDING','Scheduled','In Progress','Inactive','Rejected','REJECTED','Cancelled','Disabled','DISABLED','Draft','DRAFT',
                            'Flagged','Suspended','SUSPENDED','PROFILE_INCOMPLETE',
                            'NOT_STARTED','SERVICE_SCHEDULED','SERVICE_STARTED','COMPLETION_SUBMITTED','COMPLETION_VERIFIED',
                            'NOT_ELIGIBLE','SETTLEMENT_ELIGIBLE','SETTLEMENT_HOLD','SETTLED',
                            'PAID','PARTIAL','FAILED','DISPUTED','PAYMENT_VERIFIED','PENDING_PAYMENT'
                          ].includes(cell) ? (
                            <StatusChip status={cell} />
                          ) : (
                            <span className={`block leading-5 ${j === 0 ? (['events', 'bookings', 'vendors'].includes(kind) ? 'font-extrabold text-navy hover:text-primary' : 'font-semibold text-navy') : 'text-ink/70'}`}>
                              {cell}
                            </span>
                          )}
                        </td>
                      ))}
                      <td className="px-4 py-4 text-right text-muted align-top">
                        {kind === 'vendors' && apiData.raw?.[i] ? (
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedVendorForKyc(apiData.raw[i]);
                              }}
                              className="rounded-lg bg-primary-soft px-2.5 py-1 text-[11px] font-extrabold text-primary hover:bg-primary hover:text-white transition cursor-pointer"
                              title={apiData.raw[i].adminActions?.kycActionLabel || 'Review KYC Documents'}
                            >
                              {apiData.raw[i].adminActions?.kycActionLabel || 'Review KYC'}
                            </button>
                            {/* Force Activate / Deactivate — directly controls customer dashboard visibility */}
                            {(apiData.raw[i].activationReview?.status !== 'APPROVED' || apiData.raw[i].status !== 'ACTIVE') ? (
                              <button
                                type="button"
                                disabled={forceActivatingId === apiData.raw[i]._id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleForceActivate(apiData.raw[i], true);
                                }}
                                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer disabled:opacity-50"
                                title="Force Activate — vendor appears on customer dashboard immediately"
                              >
                                {forceActivatingId === apiData.raw[i]._id ? '...' : '⚡ Activate'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={forceActivatingId === apiData.raw[i]._id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleForceActivate(apiData.raw[i], false);
                                }}
                                className="rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 px-2.5 py-1 text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                                title="Force Deactivate — remove from customer dashboard"
                              >
                                {forceActivatingId === apiData.raw[i]._id ? '...' : 'Deactivate'}
                              </button>
                            )}
                            {apiData.raw[i].adminActions?.canApproveVerification && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleVendorVerification(apiData.raw[i], true);
                                }}
                                className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                                title="Quick Approve KYC"
                              >
                                Approve
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditModalTarget({ item: apiData.raw[i], type: 'vendor' });
                              }}
                              className="p-1.5 rounded-lg hover:bg-lavender text-muted hover:text-navy transition cursor-pointer"
                              title="Edit Vendor Details"
                            >
                              <Icon name="edit" size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setFlagModalTarget({ item: apiData.raw[i], type: 'vendor' });
                              }}
                              className={`p-1.5 rounded-lg transition cursor-pointer ${
                                apiData.raw[i].isFlagged
                                  ? 'bg-rose-50 text-rose-600 hover:bg-rose-100'
                                  : 'hover:bg-lavender text-muted hover:text-rose-600'
                              }`}
                              title={apiData.raw[i].isFlagged ? `Flagged: ${apiData.raw[i].flagReason || 'Active flag'}` : 'Flag Vendor'}
                            >
                              <Icon name="flag" size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRestrictModalTarget({ item: apiData.raw[i], type: 'vendor' });
                              }}
                              className={`p-1.5 rounded-lg transition cursor-pointer ${
                                apiData.raw[i].isRestricted || apiData.raw[i].status === 'SUSPENDED'
                                  ? 'bg-amber-50 text-amber-600 hover:bg-amber-100'
                                  : 'hover:bg-lavender text-muted hover:text-amber-600'
                              }`}
                              title={
                                apiData.raw[i].isRestricted
                                  ? `Suspended until ${new Date(apiData.raw[i].restrictedUntil).toLocaleDateString()}`
                                  : 'Restrict / Suspend for N Days'
                              }
                            >
                              <Icon name="clock" size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteModalTarget({ item: apiData.raw[i], type: 'vendor' });
                              }}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-muted hover:text-rose-600 transition cursor-pointer"
                              title="Deactivate vendor" aria-label="Deactivate vendor"
                            >
                              <Icon name="trash" size={14} />
                            </button>
                          </div>
                        ) : kind === 'customers' && apiData.raw?.[i] ? (
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditModalTarget({ item: apiData.raw[i], type: 'customer' });
                              }}
                              className="p-1.5 rounded-lg hover:bg-lavender text-muted hover:text-navy transition cursor-pointer"
                              title="Edit Customer"
                            >
                              <Icon name="edit" size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setFlagModalTarget({ item: apiData.raw[i], type: 'customer' });
                              }}
                              className={`p-1.5 rounded-lg transition cursor-pointer ${
                                apiData.raw[i].isFlagged
                                  ? 'bg-rose-50 text-rose-600 hover:bg-rose-100'
                                  : 'hover:bg-lavender text-muted hover:text-rose-600'
                              }`}
                              title={apiData.raw[i].isFlagged ? `Flagged: ${apiData.raw[i].flagReason || 'Active flag'}` : 'Flag Customer'}
                            >
                              <Icon name="flag" size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRestrictModalTarget({ item: apiData.raw[i], type: 'customer' });
                              }}
                              className={`p-1.5 rounded-lg transition cursor-pointer ${
                                apiData.raw[i].isRestricted || apiData.raw[i].status === 'SUSPENDED'
                                  ? 'bg-amber-50 text-amber-600 hover:bg-amber-100'
                                  : 'hover:bg-lavender text-muted hover:text-amber-600'
                              }`}
                              title={
                                apiData.raw[i].isRestricted
                                  ? `Suspended until ${new Date(apiData.raw[i].restrictedUntil).toLocaleDateString()}`
                                  : 'Restrict / Suspend for N Days'
                              }
                            >
                              <Icon name="clock" size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteModalTarget({ item: apiData.raw[i], type: 'customer' });
                              }}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-muted hover:text-rose-600 transition cursor-pointer"
                              title="Deactivate customer" aria-label="Deactivate customer"
                            >
                              <Icon name="trash" size={14} />
                            </button>
                          </div>
                        ) : kind === 'bookings' && apiData.raw?.[i] ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBookingForDetail(apiData.raw[i]);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-primary-soft text-primary hover:bg-primary hover:text-white transition cursor-pointer"
                          >
                            <Icon name="eye" size={13} />
                            <span>View</span>
                          </button>
                        ) : kind === 'settings' && apiData.raw?.[i] ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSettingEditTarget(apiData.raw[i]);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-primary-soft text-primary hover:bg-primary hover:text-white transition cursor-pointer"
                          >
                            <Icon name="edit" size={13} />
                            <span>Edit</span>
                          </button>
                        ) : kind === 'payments' && tab === 'Pending Approvals' && apiData.raw?.[i] ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleApprovalAction(apiData.raw[i], 'approve');
                              }}
                              className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleApprovalAction(apiData.raw[i], 'reject');
                              }}
                              className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        ) : ['events', 'reports', 'automation'].includes(kind) ? (
                          <button type="button" onClick={(e) => {
                            e.stopPropagation();
                            if (kind === 'events') setSelectedEventWorkspace(apiData.raw[i]);
                            if (kind === 'reports') handleReportExport();
                            if (kind === 'automation') navigate('/admin/operations');
                          }} className="rounded-xl bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary">
                            {kind === 'reports' ? 'Export summary' : 'View'}
                          </button>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <AdminEmptyState
              title="No records found"
              message={debouncedSearch ? `Nothing matched "${debouncedSearch}". Try another search or clear filters.` : 'There is no data to show here yet.'}
            />
          )}

          {/* Pagination */}
          {currentTotal > 0 && (
            <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
              <span>Showing {((page - 1) * limit) + 1}-{Math.min(page * limit, currentTotal)} of {currentTotal}</span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="w-7 h-7 grid place-items-center rounded-lg hover:bg-lavender disabled:opacity-50 cursor-pointer"
                  aria-label="Previous page">
                  <Icon name="chevronLeft" size={13} />
                </button>
                <button className="w-7 h-7 grid place-items-center rounded-lg bg-primary text-white font-bold">{page}</button>
                {page < currentPages && (
                  <button onClick={() => setPage(p => p + 1)} className="w-7 h-7 grid place-items-center rounded-lg hover:bg-lavender cursor-pointer">{page + 1}</button>
                )}
                {page + 1 < currentPages && (
                  <button onClick={() => setPage(p => p + 2)} className="w-7 h-7 grid place-items-center rounded-lg hover:bg-lavender cursor-pointer">{page + 2}</button>
                )}
                {page + 2 < currentPages && <span className="px-1">...</span>}
                {page + 2 < currentPages && (
                  <button onClick={() => setPage(currentPages)} className="w-7 h-7 grid place-items-center rounded-lg hover:bg-lavender cursor-pointer">{currentPages}</button>
                )}
                <button
                  onClick={() => setPage(p => Math.min(currentPages, p + 1))}
                  disabled={page === currentPages}
                  className="w-7 h-7 grid place-items-center rounded-lg hover:bg-lavender disabled:opacity-50 cursor-pointer"
                  aria-label="Next page">
                  <Icon name="chevronRight" size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {showAddModal && kind === 'coupons' && <CouponModal onClose={() => setShowAddModal(false)} onSaved={() => { setShowAddModal(false); setReloadKey((k) => k + 1); }} />}
      
      {selectedBookingForDetail && (
        <BookingDetailModal
          booking={selectedBookingForDetail}
          onClose={() => setSelectedBookingForDetail(null)}
          onRefresh={() => setReloadKey((k) => k + 1)}
        />
      )}

      {selectedVendorForKyc && (
        <VendorKycModal
          vendor={selectedVendorForKyc}
          onClose={() => setSelectedVendorForKyc(null)}
          onRefresh={() => setReloadKey((k) => k + 1)}
        />
      )}

      {editModalTarget && editModalTarget.type === 'vendor' && (
        <VendorEditModal
          vendor={editModalTarget.item}
          isOpen={true}
          onClose={() => setEditModalTarget(null)}
          onSaved={() => {
            setEditModalTarget(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      {editModalTarget && editModalTarget.type === 'customer' && (
        <CustomerEditModal
          customer={editModalTarget.item}
          isOpen={true}
          onClose={() => setEditModalTarget(null)}
          onSaved={() => {
            setEditModalTarget(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      {restrictModalTarget && (
        <UserRestrictModal
          target={restrictModalTarget.item}
          targetType={restrictModalTarget.type}
          isOpen={true}
          onClose={() => setRestrictModalTarget(null)}
          onUpdated={() => {
            setRestrictModalTarget(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      {flagModalTarget && (
        <UserFlagModal
          target={flagModalTarget.item}
          targetType={flagModalTarget.type}
          isOpen={true}
          onClose={() => setFlagModalTarget(null)}
          onUpdated={() => {
            setFlagModalTarget(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      {deleteModalTarget && (
        <ConfirmDeleteModal
          target={deleteModalTarget.item}
          targetType={deleteModalTarget.type}
          isOpen={true}
          onClose={() => setDeleteModalTarget(null)}
          onDeleted={() => {
            setDeleteModalTarget(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      {settingEditTarget && (
        <SettingEditModal
          setting={settingEditTarget}
          onClose={() => setSettingEditTarget(null)}
          onSaved={() => {
            setSettingEditTarget(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
