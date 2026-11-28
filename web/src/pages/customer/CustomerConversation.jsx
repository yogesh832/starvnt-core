import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { queueChatDelivery } from '../../../../shared/chatDelivery.ts';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon.jsx';
import ChatPolicyBanner from '../../components/ChatPolicyBanner.jsx';
import { customerApi, errorText } from './customerApi.js';
import { conversationContext, composeCustomerMessage, fileLabel, MAX_CHAT_FILE_BYTES, MAX_CHAT_LENGTH, parseTextLinks } from './customerMessageState.js';
import { CUSTOMER_INBOX_EVENT } from './useCustomerLiveUpdates.js';
import { isQuoteMessage, quoteReviewLink } from './quoteMessageActions.js';
import { notificationTarget } from './updateState.js';

const clock = value => { const date = new Date(value); return Number.isFinite(+date) ? date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''; };
const day = value => { const date = new Date(value); return Number.isFinite(+date) ? date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
export default function CustomerConversation({ thread, onClose, onSync, draftStore, liveStatus }) {
  const ctx = conversationContext(thread);
  const [draft, setDraft] = useState(() => draftStore.current.get(ctx.key) || { text: '', attachment: null });
  const [messages, setMessages] = useState([]), [loading, setLoading] = useState(true), [loadError, setLoadError] = useState('');
  const [error, setError] = useState(''), [uploading, setUploading] = useState(false), [closed, setClosed] = useState(false);
  const [localMessages, setLocalMessages] = useState(() => draftStore.current.get(`${ctx.key}:local`) || []);
  function updateLocal(transform) { const key = `${ctx.key}:local`; const next = transform(draftStore.current.get(key) || []); draftStore.current.set(key, next); if (alive.current) setLocalMessages(next); window.dispatchEvent(new Event('starvnt:local-chat-delivery')); }
  const [zoom, setZoom] = useState(null), [newMessages, setNewMessages] = useState(false);
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  const alive = useRef(true), fetching = useRef(false), queued = useRef(false), initial = useRef(true), signature = useRef('');
  const root = useRef(null), list = useRef(null), textarea = useRef(null), file = useRef(null), zoomRoot = useRef(null), zoomTrigger = useRef(null);
  const callbacks = useRef({ onSync, onClose }); callbacks.current = { onSync, onClose };
  const operation = useRef({ uploading, zoom }); operation.current = { uploading, zoom };
  const stick = useRef(true);
  useEffect(() => { const sync = () => setLocalMessages(draftStore.current.get(`${ctx.key}:local`) || []); window.addEventListener('starvnt:local-chat-delivery', sync); return () => window.removeEventListener('starvnt:local-chat-delivery', sync); }, [ctx.key, draftStore]);
  function edit(next) { setDraft(next); draftStore.current.set(ctx.key, next); }
  const scrollToEnd = useCallback(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; stick.current = true; setNewMessages(false); }, []);
  const load = useCallback(async () => {
    if (fetching.current) { queued.current = true; return; }
    fetching.current = true;
    try {
      if (!ctx.threadId && !ctx.eventId) throw new Error('This update has no linked conversation. Choose a vendor conversation from your inbox.');
      const result = ctx.threadId ? await customerApi.threadMessages(ctx.threadId) : await customerApi.messages(ctx.eventId, ctx);
      if (!alive.current) return;
      const rows = result.messages || [], next = rows.map(m => m.id || m._id).join('|');
      const changed = signature.current !== next;
      if (changed || initial.current) {
        setMessages(rows); signature.current = next;
        if (stick.current || initial.current) requestAnimationFrame(scrollToEnd); else setNewMessages(true);
        callbacks.current.onSync?.();
      }
      initial.current = false; setLoadError(''); setClosed(result.status === 'BLOCKED');
    } catch (e) { if (alive.current) setLoadError(errorText(e, 'Could not refresh this conversation.')); }
    finally {
      fetching.current = false;
      if (alive.current) { setLoading(false); if (queued.current) { queued.current = false; void load(); } }
    }
  }, [ctx.key, scrollToEnd]);
  useEffect(() => {
    alive.current = true; void load();
    const refresh = () => { if (document.visibilityState !== 'hidden') void load(); };
    const timer = setInterval(refresh, 5000);
    window.addEventListener(CUSTOMER_INBOX_EVENT, refresh); window.addEventListener('focus', refresh);
    return () => { alive.current = false; clearInterval(timer); window.removeEventListener(CUSTOMER_INBOX_EVENT, refresh); window.removeEventListener('focus', refresh); };
  }, [load]);
  useEffect(() => { const media = window.matchMedia('(max-width: 767px)'); const resized = () => setMobile(media.matches); media.addEventListener('change', resized); return () => media.removeEventListener('change', resized); }, []);
  useEffect(() => {
    const viewport = window.visualViewport; if (!mobile || !viewport) return;
    const resize = () => { root.current?.style.setProperty('--chat-viewport-height', `${viewport.height}px`); root.current?.style.setProperty('--chat-viewport-top', `${viewport.offsetTop}px`); };
    resize(); viewport.addEventListener('resize', resize); viewport.addEventListener('scroll', resize);
    return () => { viewport.removeEventListener('resize', resize); viewport.removeEventListener('scroll', resize); root.current?.style.removeProperty('--chat-viewport-height'); root.current?.style.removeProperty('--chat-viewport-top'); };
  }, [mobile]);
  useEffect(() => {
    if (!mobile) return;
    const previous = document.activeElement; root.current?.querySelector('[aria-label="Back to inbox"]')?.focus();
    const keyboard = e => {
      if (e.key === 'Escape') { e.preventDefault(); if (operation.current.zoom) setZoom(null); else if (!operation.current.uploading) callbacks.current.onClose(); return; }
      if (e.key !== 'Tab') return;
      const scope = operation.current.zoom ? zoomRoot.current : root.current;
      const items = [...(scope?.querySelectorAll('button:not(:disabled),a[href],textarea:not(:disabled),input:not(:disabled)') || [])].filter(el => el.getClientRects().length);
      const first = items[0], last = items.at(-1);
      if (e.shiftKey && (document.activeElement === first || !scope?.contains(document.activeElement))) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !scope?.contains(document.activeElement))) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', keyboard);
    return () => { document.removeEventListener('keydown', keyboard); if (previous?.isConnected) previous.focus(); };
  }, [mobile]);
  useEffect(() => {
    if (!zoom) return;
    zoomTrigger.current = document.activeElement; zoomRoot.current?.querySelector('button')?.focus();
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); setZoom(null); } if (e.key === 'Tab') { e.preventDefault(); zoomRoot.current?.querySelector('button')?.focus(); } };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); zoomTrigger.current?.focus?.(); };
  }, [zoom]);
  useEffect(() => { const el = textarea.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight + 2, 132)}px`; } }, [draft.text, mobile]);
  async function upload(e) {
    const selected = e.target.files?.[0]; e.target.value = ''; if (!selected) return;
    if (selected.size > MAX_CHAT_FILE_BYTES) { setError('Choose a file smaller than 25 MB.'); return; }
    setUploading(true); setError('');
    try {
      const result = await customerApi.uploadMedia(selected, selected.name, selected.type.startsWith('video/') ? 'VIDEO' : 'IMAGE');
      if (!result.url) throw new Error('The upload did not return a file. Please try again.');
      if (alive.current) edit({ ...draft, attachment: { url: result.url, name: selected.name, type: selected.type } });
    } catch (err) { if (alive.current) setError(errorText(err, 'Could not upload your file. Your message is still saved here.')); }
    finally { if (alive.current) setUploading(false); }
  }
  const body = composeCustomerMessage(draft.text, draft.attachment);
  async function send(e) {
    e.preventDefault(); if (uploading || closed || !body || body.length > MAX_CHAT_LENGTH || (!ctx.threadId && !ctx.eventId)) return;
    const outgoing = { id: crypto.randomUUID(), body, draft: { ...draft }, createdAt: new Date().toISOString(), status: 'submitted' };
    updateLocal(rows => [...rows, outgoing]); edit({ text: '', attachment: null }); setError('');
    stick.current = true; requestAnimationFrame(scrollToEnd); textarea.current?.focus();
    try {
      const result = await queueChatDelivery(ctx.key, () => ctx.threadId ? customerApi.postThreadMessage(ctx.threadId, body) : customerApi.postMessage(ctx.eventId, { body, ...ctx }));
      updateLocal(rows => rows.filter(row => row.id !== outgoing.id));
      if (!alive.current) return;
      if (result.message) setMessages(previous => previous.some(m => (m.id || m._id) === (result.message.id || result.message._id)) ? previous : [...previous, result.message]);
      stick.current = true; requestAnimationFrame(scrollToEnd); callbacks.current.onSync?.(); void load();
    } catch (err) {
      updateLocal(rows => rows.map(row => row.id === outgoing.id ? { ...row, status: 'failed', warning: errorText(err, 'Not delivered. Please try again.') } : row));
    }
  }
  const contextLink = thread.to ? notificationTarget({ to: thread.to, eventId: thread.eventId }) : null;
  const displayMessages = [...messages, ...localMessages.map(m => ({ ...m, senderType: 'customer', localDelivery: true }))].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
  return <section ref={root} className="customer-conversation" role={mobile ? 'dialog' : 'region'} aria-modal={mobile ? true : undefined} aria-labelledby="customer-conversation-title">
    <header className="customer-chat-header">
      <button type="button" className="customer-chat-icon customer-chat-back" aria-label="Back to inbox" disabled={uploading} onClick={onClose}><Icon name="chevronLeft" size={22} /></button>
      <span className="customer-inbox-avatar" aria-hidden="true">{(thread.vendorName || 'VP').split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</span>
      <div className="customer-chat-heading"><h2 id="customer-conversation-title">{thread.vendorName || 'Vendor conversation'}</h2><p>{[thread.vendorCategory, thread.eventName || thread.eventTitle].filter(Boolean).join(' · ') || 'Your service conversation'}</p></div>
      {contextLink && <Link className="customer-chat-context" to={contextLink}>Event workspace <Icon name="chevronRight" size={14} /></Link>}
      <button type="button" className="customer-chat-icon customer-chat-close" aria-label="Close chat" disabled={uploading} onClick={onClose}><Icon name="close" size={18} /></button>
    </header>
    <ChatPolicyBanner />
    <div className="customer-chat-connection"><span className={liveStatus === 'live' ? 'is-live' : ''} />{liveStatus === 'live' ? 'Live updates' : liveStatus === 'offline' ? 'You’re offline · drafts stay here' : 'Reconnecting · messages refresh automatically'}<button type="button" onClick={() => void load()} disabled={loading}>Refresh</button></div>
    <div ref={list} role="log" aria-label="Conversation messages" aria-live="polite" aria-relevant="additions" aria-busy={loading} className="customer-chat-messages" onScroll={() => { const el = list.current; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96; if (stick.current) setNewMessages(false); }}>
      {loading && <p className="customer-chat-empty" role="status">Loading conversation…</p>}
      {loadError && <div className="customer-chat-error" role="alert">{loadError}<button type="button" onClick={() => void load()}>Try again</button></div>}
      {!loading && !loadError && !messages.length && !localMessages.length && <div className="customer-chat-empty"><Icon name="message" size={32} /><h3>Let’s talk event details</h3><p>Ask about your service, share a reference, or discuss the next steps.</p></div>}
      {displayMessages.map((m, index) => {
        const mine = String(m.senderType).toLowerCase() === 'customer'; const parsed = parseTextLinks(m.body || m.text); const showDay = index === 0 || day(displayMessages[index - 1].createdAt) !== day(m.createdAt);
        return <Fragment key={m.id || m._id || `${m.createdAt}-${index}`}>
          {showDay && <div className="customer-chat-date"><span>{day(m.createdAt)}</span></div>}
          <div className={`customer-chat-row ${mine ? 'is-mine' : ''}`}><div className="customer-chat-bubble">
            {!mine && <p className="customer-chat-sender">{m.senderName || thread.vendorName || 'STARVNT'}</p>}
            {parsed.cleanText && <p className="customer-chat-text">{parsed.cleanText}</p>}
            {isQuoteMessage(m) && <Link className="customer-chat-file" to={quoteReviewLink({ ...m, eventId: thread.eventId })}>Review quote <Icon name="chevronRight" size={16} /></Link>}
            {!!parsed.images.length && <div className="customer-chat-image-grid">{parsed.images.map(url => <button key={url} type="button" onClick={() => setZoom(url)} aria-label="View attached image"><img src={url} alt="Message attachment" loading="lazy" decoding="async" onLoad={() => { if (stick.current) scrollToEnd(); }} /></button>)}</div>}
            {parsed.videos.map(url => <video key={url} src={url} controls playsInline preload="metadata" className="customer-chat-video" />)}
            {[...parsed.pdfs, ...parsed.driveLinks, ...parsed.otherLinks].map(url => <a className="customer-chat-file" key={url} href={url} target="_blank" rel="noopener noreferrer"><Icon name="documents" size={18} /><span>{parsed.driveLinks.includes(url) ? `Shared file · ${new URL(url).hostname}` : fileLabel(url)}</span><Icon name="arrowRight" size={15} /></a>)}
            <footer className="customer-chat-time"><time dateTime={m.createdAt}>{clock(m.createdAt)}</time>{mine && !m.localDelivery && <span aria-label="Sent">✓ Sent</span>}</footer>
            {m.localDelivery && m.status === 'failed' && <div className="customer-chat-delivery-warning" role="alert"><strong>Not delivered</strong><p>{m.warning.replace(/^Not delivered\.?\s*/i, '')}</p><button type="button" onClick={() => { if (draft.text || draft.attachment) { setError('Finish your current draft before editing this message.'); return; } edit(m.draft); updateLocal(rows => rows.filter(row => row.id !== m.id)); textarea.current?.focus(); }}>Edit message</button><button type="button" onClick={() => updateLocal(rows => rows.filter(row => row.id !== m.id))}>Dismiss</button></div>}
          </div></div>
        </Fragment>;
      })}
    </div>
    {newMessages && <button type="button" className="customer-chat-new" onClick={scrollToEnd}>New messages ↓</button>}
    {error && <p role="alert" className="customer-chat-error">{error}</p>}
    {closed ? <p className="customer-chat-closed">This conversation is closed. You can still read its messages.</p> : <form className="customer-chat-compose" onSubmit={send}>
      {draft.attachment && <div className="customer-chat-attachment">{draft.attachment.type.startsWith('image/') ? <img src={draft.attachment.url} alt="Ready to send" /> : <Icon name="documents" size={24} />}<span>{draft.attachment.name}<small>Ready to send</small></span><button type="button" className="customer-chat-icon" aria-label="Remove attachment" onClick={() => edit({ ...draft, attachment: null })}><Icon name="close" size={16} /></button></div>}
      <div className="customer-chat-compose-row"><input ref={file} type="file" accept="image/*,video/*,application/pdf,.doc,.docx,.txt,.zip" hidden onChange={upload} aria-label="Choose a message attachment" />
        <button type="button" className="customer-chat-icon customer-chat-attach" aria-label="Attach a file" disabled={uploading} onClick={() => file.current?.click()}><Icon name="image" size={21} /></button>
        <textarea ref={textarea} aria-label="Message to vendor" rows={1} placeholder="Write your message…" value={draft.text} disabled={uploading} onChange={e => edit({ ...draft, text: e.target.value })} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); if (body.length <= MAX_CHAT_LENGTH) e.currentTarget.form.requestSubmit(); } }} />
        <button type="submit" className="customer-chat-send" aria-label="Send message" disabled={uploading || !body || body.length > MAX_CHAT_LENGTH || (!ctx.threadId && !ctx.eventId)}><Icon name="send" size={20} /><span>Send</span></button>
      </div>
      <div className="customer-chat-compose-hint"><span role="status">{uploading ? 'Uploading attachment…' : 'No phone numbers · Keep chat on STARVNT'}</span><span className={body.length > MAX_CHAT_LENGTH ? 'over-limit' : ''}>{body.length}/{MAX_CHAT_LENGTH}</span></div>
    </form>}
    {zoom && <div ref={zoomRoot} className="customer-chat-lightbox" role="dialog" aria-modal="true" aria-label="Attachment preview"><button type="button" aria-label="Close image preview" className="customer-chat-icon" onClick={() => setZoom(null)}><Icon name="close" size={22} /></button><img src={zoom} alt="Full-size message attachment" /></div>}
  </section>;
}
