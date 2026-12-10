import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, X, LogOut, Sparkles, Plus, UserRound } from 'lucide-react';
import { readCollapsed, saveCollapsed, swipeDirection, type SidebarPlatform } from './sidebarState';
import './workspaceSidebar.css';

export interface SidebarItem {
  key: string;
  label: string;
  to?: string;
  icon: ReactNode;
  active?: boolean;
  badge?: number | null;
  onSelect?: () => void;
}
export interface SidebarGroup { label: string; items: SidebarItem[] }
interface SidebarProps {
  platform: SidebarPlatform;
  id: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerRef: RefObject<HTMLButtonElement>;
  contentRef: RefObject<HTMLDivElement>;
  logo: ReactNode;
  groups: SidebarGroup[];
  actions: SidebarItem[];
  account: { name: string; detail?: string; avatar?: string; to: string };
  onLogout: () => void;
  loggingOut?: boolean;
  onNavigate?: (item: SidebarItem) => void;
  themeAction?: ReactNode;
}

export default function WorkspaceSidebar(props: SidebarProps) {
  const { platform, id, open, onOpenChange, triggerRef, contentRef, groups, actions, account } = props;
  const location = useLocation();
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [desktop, setDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches);
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try { return readCollapsed(platform, window.localStorage, window.matchMedia('(max-width: 1023px)').matches); }
    catch { return false; }
  });
  const tooltipId = useId();
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);
  const close = () => onOpenChange(false);
  const drawerOpen = open && !desktop;
  const mini = desktop && collapsed;

  useEffect(() => { if (panel.current) panel.current.inert = !desktop && !drawerOpen; }, [desktop, drawerOpen]);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)');
    const change = () => { setDesktop(media.matches); setTip(null); if (media.matches) onOpenChange(false); };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, [onOpenChange]);
  useEffect(() => { onOpenChange(false); setTip(null); }, [location.pathname, location.search, onOpenChange]);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === `starvnt:${platform}:sidebar-collapsed`) setCollapsed(event.newValue === 'true');
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [platform]);

  // Only the mobile drawer is modal. Desktop navigation never traps focus.
  useEffect(() => {
    if (!drawerOpen) return;
    const content = contentRef.current;
    const slot = panel.current?.parentElement;
    const backgrounds = new Set<Element>([...(slot?.parentElement?.children || [])].filter(element => element !== slot));
    if (content) backgrounds.add(content);
    const previousInert = [...backgrounds].map(element => ({ element, inert: element.hasAttribute('inert') }));
    backgrounds.forEach(element => element.setAttribute('inert', ''));
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focus = () => closeButton.current?.focus({ preventScroll: true });
    const frame = requestAnimationFrame(focus);
    const timer = window.setTimeout(focus, 260);
    const controls = () => [...(panel.current?.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),[tabindex="0"]') || [])].filter(el => el.getClientRects().length);
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onOpenChange(false); }
      if (event.key !== 'Tab') return;
      const elements = controls(), first = elements[0], last = elements.at(-1);
      if (event.shiftKey && (document.activeElement === first || !panel.current?.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !panel.current?.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
    };
    const keepFocus = (event: FocusEvent) => { if (!panel.current?.contains(event.target as Node)) focus(); };
    document.addEventListener('keydown', keyboard);
    document.addEventListener('focusin', keepFocus);
    return () => {
      cancelAnimationFrame(frame); clearTimeout(timer);
      document.removeEventListener('keydown', keyboard); document.removeEventListener('focusin', keepFocus);
      previousInert.forEach(({ element, inert }) => { if (!inert) element.removeAttribute('inert'); });
      document.body.style.overflow = previousOverflow;
      triggerRef.current?.focus({ preventScroll: true });
    };
  }, [drawerOpen, onOpenChange, contentRef, triggerRef]);

  useEffect(() => {
    if (desktop) return;
    let start: { x: number; y: number } | null = null;
    const begin = (event: TouchEvent) => {
      const touch = event.touches[0];
      start = event.touches.length === 1 && (drawerOpen ? panel.current?.contains(event.target as Node) : touch.clientX <= 24) ? { x: touch.clientX, y: touch.clientY } : null;
    };
    const end = (event: TouchEvent) => {
      if (!start || !event.changedTouches[0]) return;
      const touch = event.changedTouches[0], direction = swipeDirection(start, { x: touch.clientX, y: touch.clientY });
      if (drawerOpen && direction === 'left') onOpenChange(false);
      if (!drawerOpen && direction === 'right') onOpenChange(true);
      start = null;
    };
    const cancel = () => { start = null; };
    document.addEventListener('touchstart', begin, { passive: true });
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', cancel);
    return () => { document.removeEventListener('touchstart', begin); document.removeEventListener('touchend', end); document.removeEventListener('touchcancel', cancel); };
  }, [desktop, drawerOpen, onOpenChange]);

  function toggleCollapsed() {
    const next = !collapsed; setCollapsed(next); setTip(null);
    try { saveCollapsed(platform, next, window.localStorage); } catch { /* No storage available. */ }
  }
  function showTip(element: HTMLElement, text: string) {
    if (!mini) return;
    const rect = element.getBoundingClientRect();
    setTip({ text, top: Math.min(window.innerHeight - 32, Math.max(24, rect.top + rect.height / 2)), left: rect.right + 12 });
  }
  function select(item: SidebarItem) { setTip(null); close(); props.onNavigate?.(item); item.onSelect?.(); }
  function renderItem(item: SidebarItem, action = false) {
    const label = item.badge ? `${item.label}, ${item.badge} unread` : item.label;
    const shared = {
      className: `sv-sidebar-item ${action ? 'sv-sidebar-action' : ''}`,
      'aria-label': label, 'aria-current': item.active ? 'page' as const : undefined,
      'aria-describedby': mini && tip?.text === label ? tooltipId : undefined,
      onClick: () => select(item),
      onMouseEnter: (e: React.MouseEvent<HTMLElement>) => showTip(e.currentTarget, label),
      onMouseLeave: () => setTip(null),
      onFocus: (e: React.FocusEvent<HTMLElement>) => showTip(e.currentTarget, label),
      onBlur: () => setTip(null),
    };
    const children = <><span className="sv-sidebar-icon" aria-hidden="true">{item.icon}</span><span className="sv-sidebar-label">{item.label}</span>{!!item.badge && item.badge > 0 && <span className="sv-sidebar-badge" aria-hidden="true">{item.badge > 99 ? '99+' : item.badge}</span>}</>;
    return item.to ? <Link key={item.key} to={item.to} {...shared}>{children}</Link> : <button key={item.key} type="button" {...shared}>{children}</button>;
  }
  return <div className="sv-sidebar-slot" data-collapsed={collapsed}>
    <div className="sv-sidebar-overlay" data-open={drawerOpen} aria-hidden="true" onClick={close} />
    <aside ref={panel} id={id} className="sv-sidebar" data-platform={platform} data-open={drawerOpen} data-collapsed={collapsed} role={drawerOpen ? 'dialog' : undefined} aria-modal={drawerOpen || undefined} aria-label={`${platform === 'partner' ? 'Partner' : 'Customer'} navigation`} aria-hidden={!desktop && !drawerOpen || undefined}>
      <div className="sv-sidebar-brand">
        <Link to={platform === 'partner' ? '/vendor/dashboard' : '/customer'} onClick={close} aria-label="STARVNT workspace home" className="sv-sidebar-logo">{props.logo}<span className="sv-sidebar-word"><strong>STARVNT</strong><small>{platform === 'partner' ? 'PARTNER WORKSPACE' : 'YOUR EVENT WORKSPACE'}</small></span></Link>
        <button type="button" className="sv-sidebar-close" ref={closeButton} onClick={close} aria-label="Close navigation"><X size={20} /></button>
      </div>
      <button type="button" className="sv-sidebar-toggle" onClick={toggleCollapsed} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} aria-expanded={!collapsed} aria-controls={`${id}-sections`}>
        {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}<span className="sv-sidebar-label">Collapse navigation</span>
      </button>
      <div className="sv-sidebar-actions">{actions.map(item => renderItem(item, true))}</div>
      <nav id={`${id}-sections`} aria-label={`${platform === 'partner' ? 'Partner' : 'Customer'} sections`} className="sv-sidebar-scroll" onScroll={() => setTip(null)}>
        {groups.filter(group => group.items.length).map((group, index) => <section className="sv-sidebar-group" key={group.label} aria-labelledby={`${id}-group-${index}`}><h2 id={`${id}-group-${index}`}>{group.label}</h2>{group.items.map(item => renderItem(item))}</section>)}
      </nav>
      <div className="sv-sidebar-account">
        <Link to={account.to} onClick={close} className="sv-sidebar-profile" aria-label={`Profile: ${account.name}`} onMouseEnter={e => showTip(e.currentTarget, account.name)} onMouseLeave={() => setTip(null)} onFocus={e => showTip(e.currentTarget, account.name)} onBlur={() => setTip(null)}>
          {account.avatar ? <img src={account.avatar} alt="" width={36} height={36} /> : <span className="sv-sidebar-avatar">{account.name.charAt(0).toUpperCase() || <UserRound size={18} />}</span>}
          <span className="sv-sidebar-label"><strong>{account.name}</strong><small>{account.detail}</small></span>
        </Link>
        <div className="sv-sidebar-account-actions">{props.themeAction}<button type="button" onClick={() => { close(); props.onLogout(); }} disabled={props.loggingOut} aria-label={props.loggingOut ? 'Signing out' : 'Sign out'} title="Sign out"><LogOut size={18} /></button></div>
      </div>
    </aside>
    {tip && mini && createPortal(<div id={tooltipId} role="tooltip" className="sv-sidebar-tooltip" style={{ top: tip.top, left: tip.left }}>{tip.text}</div>, document.body)}
  </div>;
}

export const sidebarActionIcons = { aura: <Sparkles size={19} />, newEvent: <Plus size={19} /> };
