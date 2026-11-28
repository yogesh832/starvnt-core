import CustomerConversation from './CustomerConversation.jsx';
import { conversationContext, filterInboxThreads, inboxThreads, parseTextLinks } from './customerMessageState.js';
import { CUSTOMER_INBOX_EVENT } from './useCustomerLiveUpdates.js';
import './customerInbox.css';
export { parseTextLinks } from './customerMessageState.js';
import ProductFeedback from '../../components/ProductFeedback.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../../components/Icon.jsx';
import { customerApi, errorText } from './customerApi.js';
import { Empty, PageSkeleton, Tabs, useLoad } from './customerUi.jsx';
import { isQuoteMessage, quoteReviewLink } from './quoteMessageActions.js';
import { useCurrentEvent } from './currentEvent.jsx';
import { notificationTarget, updateCategory, belongsToEvent, withoutDuplicateMessages } from './updateState.js';

const when = (t) => {
  if (!t) return '';
  const d = new Date(t);
  return isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

const TONE = {
  payment: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-100 dark:border-emerald-800/40',
  booking: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-100 dark:border-blue-800/40',
  completion: 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-100 dark:border-teal-800/40',
  cancellation: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-100 dark:border-rose-800/40',
  message: 'bg-primary-soft dark:bg-primary/20 text-primary dark:text-[#a5b4fc] border-primary/20',
  event_day: 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border-violet-100 dark:border-violet-800/40',
  quote: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-100 dark:border-amber-800/40',
  enquiry: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-100 dark:border-indigo-800/40',
  system: 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-gray-700',
};

const ICONS = {
  payment: 'payments',
  booking: 'calendar',
  completion: 'check',
  cancellation: 'close',
  message: 'message',
  event_day: 'star',
  quote: 'quotes',
  enquiry: 'message',
  system: 'bell',
};

function getSafeNotificationLink(n) {
  if (n.to && !['/customer', '/customer/updates', '/customer/events'].includes(n.to)) return notificationTarget(n);
  if (isQuoteMessage(n)) return quoteReviewLink(n);
  const type = String(n.type || '').toLowerCase();
  const body = String(n.body || n.lastMessageText || n.text || '').toLowerCase();
  const title = String(n.title || n.senderName || '').toLowerCase();

  const isCompletion =
    ['completion'].includes(type) ||
    body.includes('completion evidence') ||
    body.includes('verify completion') ||
    body.includes('action required') ||
    body.includes('work marked done') ||
    title.includes('completion evidence');

  if (isCompletion) {
    return n.eventId ? `/customer/events/${n.eventId}/bookings` : '/customer/go/bookings';
  }
  if (['booking', 'payment'].includes(type)) {
    return n.eventId ? `/customer/events/${n.eventId}/bookings` : '/customer/go/bookings';
  }
  if (type === 'quote') {
    return n.eventId ? `/customer/events/${n.eventId}/quotes` : '/customer/go/quotes';
  }
  if (type === 'message') {
    return n.eventId ? `/customer/events/${n.eventId}/circle` : '/customer/go/bookings';
  }
  if (type === 'event_day') {
    return n.eventId ? `/customer/events/${n.eventId}/event-day` : '/customer/events';
  }
  if (n.to && !['/customer', '/customer/updates', '/customer/events'].includes(n.to)) {
    return n.to;
  }
  return n.eventId ? `/customer/events/${n.eventId}/bookings` : '/customer/go/bookings';
}

/** Messages & Updates Page: real-time notifications, vendor threads, and Aura+ chats. */
export default function UpdatesPage({ onRead, liveStatus = 'connecting' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'all';
  const { data, error, loading, reload, setData } = useLoad(() => customerApi.updates(), []);
  const [tab, setTab] = useState(initialTab);
  const { events } = useCurrentEvent();
  const eventId = searchParams.get('event') || '';
  const [category, setCategory] = useState('');
  const [actionError, setActionError] = useState('');
  useEffect(() => { setActiveThread(null); }, [eventId]);
  const [markingRead, setMarkingRead] = useState(false);
  const [activeThread, setActiveThread] = useState(null);
  const [query, setQuery] = useState(''), [unreadOnly, setUnreadOnly] = useState(false);
  const draftStore = useRef(new Map());
  const syncRef = useRef({ reload, onRead }); syncRef.current = { reload, onRead };
  useEffect(() => { const refresh = () => syncRef.current.reload(); window.addEventListener(CUSTOMER_INBOX_EVENT, refresh); return () => window.removeEventListener(CUSTOMER_INBOX_EVENT, refresh); }, []);
  const openedQueryThread = useRef(null);

  useEffect(() => {
    const id = searchParams.get('thread');
    if (!id) { openedQueryThread.current = null; return; }
    if (openedQueryThread.current === id) return;
    const match = data?.threads?.find((item) => item.id === id && belongsToEvent(item, eventId));
    if (match) {
      openedQueryThread.current = id;
      setActiveThread(match); setTab('messages');
    }
  }, [searchParams, data?.threads, eventId]);

  useEffect(() => {
    const queryTab = searchParams.get('tab');
    if (queryTab && ['all', 'messages', 'aura', 'important'].includes(queryTab)) {
      setTab(queryTab);
    }
  }, [searchParams]);

  const handleTabChange = (newTab) => {
    setTab(newTab); setActiveThread(null); openedQueryThread.current = null;
    const next = new URLSearchParams(searchParams); next.set('tab', newTab); next.delete('thread'); setSearchParams(next);
  };

  const handleMarkAllRead = async () => {
    try {
      setActionError(''); setMarkingRead(true);
      await customerApi.readAll();
      onRead?.();
      await reload();
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setMarkingRead(false);
    }
  };

  if (loading) return <PageSkeleton title="Updates" count={4} type="list" />;

  if (error) {
    return (
      <div className="max-w-3xl mx-auto space-y-4 py-8">
        <div className="rounded-3xl bg-white dark:bg-[#161926] border border-red-100 dark:border-red-900/40 p-6 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-500 grid place-items-center mx-auto">
            <Icon name="help" size={20} />
          </div>
          <div className="text-sm font-extrabold text-navy dark:text-white">Could not load updates</div>
          <p className="text-xs text-muted dark:text-slate-400 max-w-sm mx-auto">{errorText(error)}</p>
          <button
            onClick={reload}
            className="rounded-xl bg-primary text-white text-xs font-bold px-4 py-2 hover:bg-primary-dark transition cursor-pointer"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  const notifications = (data?.notifications || []).filter(item => belongsToEvent(item, eventId) && (!category || updateCategory(item) === category));
  const threads = (data?.threads || []).filter(item => belongsToEvent(item, eventId));
  const vendorMessages = (data?.vendorMessages || []).filter(item => belongsToEvent(item, eventId));
  const auraConversations = (data?.auraConversations || []).filter(item => belongsToEvent(item, eventId));
  const important = notifications.filter((n) => n.important);

  const uniqueMessageItems = withoutDuplicateMessages(vendorMessages, notifications)
    .map((m) => {
      const bodyLower = String(m.body || '').toLowerCase();
      const isCompletionMsg =
        bodyLower.includes('completion evidence') ||
        bodyLower.includes('verify completion') ||
        bodyLower.includes('action required') ||
        bodyLower.includes('work marked done');

      return {
        id: `msg:${m.id}`,
        type: isQuoteMessage(m) ? 'quote' : isCompletionMsg ? 'completion' : 'message',
        title: m.senderType === 'customer' ? 'You sent a message' : `${m.senderName || 'Vendor'}`,
        body: m.body,
        eventId: m.eventId,
        eventTitle: m.eventTitle,
        createdAt: m.createdAt,
        read: true,
        to: isCompletionMsg
          ? (m.eventId ? `/customer/events/${m.eventId}/bookings` : '/customer/go/bookings')
          : (m.to || (m.eventId ? `/customer/events/${m.eventId}/circle` : '/customer/events')),
      };
    });

  const allItems = [...notifications, ...uniqueMessageItems.filter(item => !category || updateCategory(item) === category)].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );

  const markThreadNotificationsRead = (t) => {
    const ctx = conversationContext(t);
    const matching = (notifications || []).filter(
      (n) => !n.read && n.id && !String(n.id).startsWith('msg:') && (
        (ctx.threadId && n.threadId === ctx.threadId) ||
        (n.type === 'message' && ctx.eventId && n.eventId === ctx.eventId)
      )
    );
    if (!matching.length) return;
    Promise.all(matching.map((n) => customerApi.readNotification(n.id).catch(() => null))).then(() => {
      const readIds = new Set(matching.map((n) => n.id));
      setData((previous) => ({
        ...previous,
        unread: Math.max(0, (previous.unread || 0) - matching.length),
        notifications: (previous.notifications || []).map((row) =>
          readIds.has(row.id) ? { ...row, read: true, readAt: new Date().toISOString() } : row
        ),
      }));
      onRead?.();
    });
  };

  const openThread = t => {
    setActiveThread(t);
    setTab('messages');
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'messages');
    const id = conversationContext(t).threadId;
    if (id) { next.set('thread', id); openedQueryThread.current = id; } else next.delete('thread');
    setSearchParams(next);
    markThreadNotificationsRead(t);
  };
  const closeThread = () => { setActiveThread(null); const next = new URLSearchParams(searchParams); next.delete('thread'); openedQueryThread.current = null; setSearchParams(next); reload(); onRead?.(); };
  const conversations = inboxThreads(threads, vendorMessages);
  const visibleThreads = filterInboxThreads(conversations, query, unreadOnly);

  const handleNotificationClick = async n => {
    if (n.read || !n.id || String(n.id).startsWith('msg:')) return;
    setActionError('');
    try {
      await customerApi.readNotification(n.id);
      setData(previous => ({ ...previous, unread: Math.max(0, (previous.unread || 0) - 1), notifications: (previous.notifications || []).map(row => row.id === n.id ? { ...row, read: true, readAt: new Date().toISOString() } : row) }));
      onRead?.();
    } catch (err) { setActionError(errorText(err, 'Could not mark this update as read.')); }
  };

  const renderNotificationList = (items) =>
    items.length === 0 ? (
      <Empty title="No updates yet">Booking, payment, quote and vendor updates will appear here.</Empty>
    ) : (
      <div className="space-y-2.5">
        {items.map((n, idx) => {
          const typeKey = isQuoteMessage(n) ? 'quote' : String(n.type || 'system').toLowerCase();
          const typeLabel = isQuoteMessage(n) ? 'quote' : String(n.type || 'update').replace(/_/g, ' ');
          const targetUrl = getSafeNotificationLink(n);

          const isMsg = typeKey === 'message';
          const ContentWrapper = isMsg ? 'div' : Link;
          const wrapperProps = isMsg
            ? {
                onClick: () => {
                  handleNotificationClick(n);
                  openThread(threads.find((t) => t.id === n.threadId) || {
                    id: n.id,
                    threadId: n.threadId,
                    eventId: n.eventId,
                    vendorName: n.title || 'Vendor Partner',
                    bookingId: n.bookingId,
                  });
                },
                role: 'button', tabIndex: 0, onKeyDown: event => { if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); handleNotificationClick(n); openThread(threads.find(t => t.id === n.threadId) || { threadId: n.threadId, eventId: n.eventId, vendorName: n.title }); } },
                className: `block bg-white dark:bg-[#161926] rounded-2xl border border-gray-100 dark:border-gray-800 hover:border-primary/40 dark:hover:border-primary/50 shadow-xs hover:shadow-sm p-4 transition group cursor-pointer ${
                  !n.read ? 'ring-1 ring-primary/40' : ''
                }`,
              }
            : {
                to: targetUrl,
                onClick: () => handleNotificationClick(n),
                className: `block bg-white dark:bg-[#161926] rounded-2xl border border-gray-100 dark:border-gray-800 hover:border-primary/40 dark:hover:border-primary/50 shadow-xs hover:shadow-sm p-4 transition group ${
                  !n.read ? 'ring-1 ring-primary/40' : ''
                }`,
              };

          return (
            <div key={n.id || `notif-${idx}`}><ContentWrapper {...wrapperProps}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider rounded-full px-2.5 py-0.5 border ${
                    TONE[typeKey] || TONE.system
                  }`}
                >
                  <Icon name={ICONS[typeKey] || 'bell'} size={12} />
                  <span>{typeLabel} · {updateCategory(n)}</span>
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-muted">{n.read ? 'Read' : 'Unread'} · In-app</span>
                  {!n.read && <span className="w-2 h-2 rounded-full bg-primary" title="Unread" />}
                  <span className="text-[10px] text-muted dark:text-slate-400">{when(n.createdAt)}</span>
                </div>
              </div>
              <div className="text-sm font-bold text-navy dark:text-white group-hover:text-primary dark:group-hover:text-[#a5b4fc] transition mt-2">{n.title}</div>
              {n.body && (() => {
                const parsedBody = parseTextLinks(n.body);
                const hasMedia = parsedBody.images.length || parsedBody.videos.length || parsedBody.pdfs.length || parsedBody.driveLinks.length || parsedBody.otherLinks.length;
                return (
                  <div className="mt-1 space-y-2">
                    {parsedBody.cleanText && (
                      <p className="text-xs text-ink/80 dark:text-slate-300 leading-relaxed">{parsedBody.cleanText}</p>
                    )}
                    {hasMedia > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {parsedBody.images.slice(0, 4).map((imgUrl, imgIdx) => (
                          <img
                            key={`${imgUrl}-${imgIdx}`}
                            src={imgUrl}
                            alt="Message attachment"
                            loading="lazy" decoding="async" className="w-14 h-14 rounded-xl object-cover border border-gray-200 dark:border-gray-700"
                          />
                        ))}
                        {parsedBody.images.length > 4 && (
                          <span className="text-[11px] font-bold text-primary bg-primary-soft px-2.5 py-1 rounded-xl">
                            +{parsedBody.images.length - 4} more
                          </span>
                        )}
                        {parsedBody.videos.length > 0 && (
                          <span className="text-[11px] font-semibold text-navy dark:text-slate-200 bg-lavender/60 dark:bg-white/10 px-2.5 py-1 rounded-xl">
                            🎬 {parsedBody.videos.length} video{parsedBody.videos.length > 1 ? 's' : ''}
                          </span>
                        )}
                        {parsedBody.pdfs.length > 0 && (
                          <span className="text-[11px] font-semibold text-navy dark:text-slate-200 bg-lavender/60 dark:bg-white/10 px-2.5 py-1 rounded-xl">
                            📄 {parsedBody.pdfs.length} document{parsedBody.pdfs.length > 1 ? 's' : ''}
                          </span>
                        )}
                        {parsedBody.driveLinks.length > 0 && (
                          <span className="text-[11px] font-semibold text-navy dark:text-slate-200 bg-lavender/60 dark:bg-white/10 px-2.5 py-1 rounded-xl">
                            📁 {parsedBody.driveLinks.length} link{parsedBody.driveLinks.length > 1 ? 's' : ''}
                          </span>
                        )}
                        {parsedBody.otherLinks.length > 0 && (
                          <span className="text-[11px] font-semibold text-navy dark:text-slate-200 bg-lavender/60 dark:bg-white/10 px-2.5 py-1 rounded-xl">
                            {parsedBody.otherLinks.length} shared link{parsedBody.otherLinks.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
              <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-gray-50 dark:border-gray-800">
                <span className="text-[11px] font-medium text-muted dark:text-slate-400 truncate">
                  {n.eventTitle ? `📍 ${n.eventTitle}` : 'Account update'}
                </span>
                <span className={`${isQuoteMessage(n) ? 'rounded-xl bg-primary text-white px-3 py-2' : 'text-primary dark:text-[#a5b4fc]'} text-xs font-bold group-hover:translate-x-0.5 transition flex items-center gap-0.5`}>
                  <span>{isQuoteMessage(n) ? 'Review quote' : isMsg ? 'Open conversation' : ['completion', 'booking', 'payment'].includes(typeKey) ? 'View booking status' : 'View'}</span>
                  <Icon name="chevronRight" size={13} />
                </span>
              </div>
            </ContentWrapper>
            {notifications.some(row => row.id === n.id) && <details className="customer-inbox-feedback"><summary>Feedback on this update</summary><ProductFeedback kind="NOTIFICATION" reference={n.id} /></details>}
            </div>
          );
        })}
      </div>
    );

  return (
    <div className="customer-library customer-inbox">
      <header className="customer-inbox-header">
        <div><span className="customer-inbox-eyebrow">YOUR EVENT CONNECTIONS</span><h1>Messages & updates</h1><p>Keep every conversation and event detail in one place.</p></div>
        <div className="customer-inbox-actions"><span className="customer-inbox-live" role="status"><i className={liveStatus === 'live' ? 'is-live' : ''} />{liveStatus === 'live' ? 'Live updates' : liveStatus === 'offline' ? 'Offline' : liveStatus === 'paused' ? 'Paused' : 'Connecting'}</span><button type="button" className="customer-inbox-refresh" aria-label="Refresh updates" onClick={reload}><Icon name="trend" size={18} /></button>{data?.unread > 0 && <button className="customer-inbox-read-all" disabled={markingRead} onClick={handleMarkAllRead}>{markingRead ? 'Marking…' : 'Mark all read'}</button>}</div>
      </header>
      {actionError && <p role="alert" className="text-sm text-red-600">{actionError}</p>}
      <div className="customer-inbox-filters"><label className="block text-sm">Filter updates by event<select aria-label="Filter updates by event" className="block w-full rounded-xl border bg-white text-navy p-3 mt-1" value={eventId} onChange={event => { const next = new URLSearchParams(searchParams); event.target.value ? next.set('event', event.target.value) : next.delete('event'); next.delete('thread'); openedQueryThread.current = null; setSearchParams(next); }}><option value="">All events & account</option>{events.map(event => <option key={event.id} value={event.id}>{event.title || event.eventTypeLabel}</option>)}</select></label><label className="block text-sm">Activity category (All & Important)<select aria-label="Activity category (All & Important)" className="block w-full rounded-xl border bg-white text-navy p-3 mt-1" value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{['Transactional', 'Operational', 'Aura+', 'Promotional'].map(value => <option key={value}>{value}</option>)}</select></label></div>
      <Link className="customer-secondary-action" to="/customer/settings/notifications">Notification settings</Link>
      {/* Filter Tabs */}
      <div className="customer-inbox-tabs"><Tabs
        value={tab}
        onChange={handleTabChange}
        tabs={[
          { key: 'all', label: 'All', count: allItems.length },
          { key: 'messages', label: 'Messages', count: conversations.length },
          { key: 'aura', label: 'Aura+', count: auraConversations.length },
          { key: 'important', label: 'Important', count: important.length },
        ]}
      /></div>

      {/* Tab Contents */}
      {tab === 'all' && renderNotificationList(allItems)}
      {tab === 'important' && renderNotificationList(important)}

      {tab === 'messages' && <div className={`customer-inbox-workspace ${activeThread ? 'has-conversation' : ''}`}>
        <aside className="customer-inbox-list" aria-label="Vendor conversations">
          <div className="customer-inbox-list-head"><div><h2>Inbox <span>{conversations.length}</span></h2><p>Conversations with your event team</p></div><label className="customer-inbox-search"><Icon name="search" size={18} /><input aria-label="Search conversations" placeholder="Search vendor or event…" value={query} onChange={e => setQuery(e.target.value)} />{query && <button type="button" aria-label="Clear conversation search" onClick={() => setQuery('')}><Icon name="close" size={14} /></button>}</label><div className="customer-inbox-chips"><button type="button" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>All conversations</button><button type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>Unread <span>{conversations.filter(t => t.unreadCount > 0).length}</span></button></div></div>
          <div className="customer-inbox-thread-list">{visibleThreads.map(t => { const selected = activeThread && conversationContext(activeThread).key === conversationContext(t).key; const preview = parseTextLinks(t.lastMessageText); return <button type="button" key={conversationContext(t).key} aria-pressed={Boolean(selected)} className={`customer-inbox-thread ${selected ? 'is-selected' : ''} ${t.unreadCount > 0 ? 'is-unread' : ''}`} onClick={() => openThread(t)}><span className="customer-inbox-avatar" aria-hidden="true">{(t.vendorName || 'VP').split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</span><span className="customer-inbox-thread-copy"><span className="customer-inbox-thread-top"><strong>{t.vendorName || 'Vendor partner'}</strong><time dateTime={t.lastMessageAt}>{t.lastMessageAt ? new Date(t.lastMessageAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''}</time></span><span className="customer-inbox-thread-event">{t.eventName || t.eventTitle || 'Your event'}{t.vendorCategory ? ` · ${t.vendorCategory}` : ''}</span><span className="customer-inbox-thread-preview">{preview.cleanText || (preview.images.length ? 'Photo attachment' : preview.videos.length ? 'Video attachment' : preview.pdfs.length ? 'Document attachment' : preview.driveLinks.length || preview.otherLinks.length ? 'Shared link' : 'Start a conversation')}</span></span>{t.unreadCount > 0 && <span className="customer-inbox-unread" aria-label={`${t.unreadCount} unread messages`}>{t.unreadCount > 99 ? '99+' : t.unreadCount}</span>}</button>; })}
            {!visibleThreads.length && <div className="customer-inbox-list-empty"><Icon name="message" size={28} /><h3>{query ? 'No matching conversations' : unreadOnly ? 'You’re all caught up' : 'Your inbox starts here'}</h3><p>{query ? 'Try another vendor name or event.' : unreadOnly ? 'Choose All conversations to see your message history.' : 'Your vendor conversations will appear here when you discuss a service or booking.'}</p>{(query || unreadOnly) && <button type="button" onClick={() => { setQuery(''); setUnreadOnly(false); }}>Show all conversations</button>}</div>}
          </div>
        </aside>
        <div className="customer-inbox-conversation-pane">{activeThread ? <CustomerConversation key={conversationContext(activeThread).key} thread={activeThread} draftStore={draftStore} liveStatus={liveStatus} onClose={closeThread} onSync={() => { reload(); onRead?.(); }} /> : <div className="customer-inbox-welcome"><span className="customer-inbox-welcome-art"><Icon name="message" size={38} /></span><h2>A little clarity, one message away.</h2><p>Select a conversation to discuss the details, share inspiration, and keep your event moving.</p><div><Icon name="image" size={17} /> Share photos & files <span>·</span><Icon name="calendar" size={17} /> Keep event context</div></div>}</div>
      </div>}

      {/* Aura+ Planning Conversations Tab */}
      {tab === 'aura' && (
        <div className="space-y-3">
          <Link
            to="/customer/aura?new=1"
            className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary/30 bg-primary-soft/30 dark:bg-primary/10 hover:bg-primary-soft/60 dark:hover:bg-primary/20 text-primary dark:text-[#a5b4fc] text-xs font-bold py-3.5 transition"
          >
            <Icon name="aura" size={16} />
            <span>+ Start a New Aura+ Planning Session</span>
          </Link>
          {auraConversations.length === 0 ? (
            <Empty title="No Aura+ conversations yet">
              Conversations with Aura+ will be saved here so you can review or resume them anytime.
            </Empty>
          ) : (
            <div className="space-y-2.5">
              {auraConversations.map((c) => (
                <Link
                  key={c.sessionId}
                  to={
                    c.eventId
                      ? `/customer/aura?event=${c.eventId}&session=${c.sessionId}`
                      : `/customer/aura?session=${c.sessionId}`
                  }
                  className="block bg-white dark:bg-[#161926] rounded-2xl border border-gray-100 dark:border-gray-800 hover:border-primary/40 dark:hover:border-primary/50 shadow-xs hover:shadow-sm p-4 transition group"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary to-[#9b6dff] text-white grid place-items-center shrink-0 shadow-xs">
                        <Icon name="aura" size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-navy dark:text-white group-hover:text-primary dark:group-hover:text-[#a5b4fc] transition truncate">
                          {c.eventTitle || 'Event Planning with Aura+'}
                        </div>
                        <div className="text-[11px] text-muted dark:text-slate-400 mt-0.5">Last active {when(c.updatedAt)}</div>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-primary dark:text-[#a5b4fc] group-hover:translate-x-0.5 transition flex items-center gap-1 shrink-0">
                      <span>Resume</span>
                      <Icon name="chevronRight" size={14} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

    </div>
  );
}
