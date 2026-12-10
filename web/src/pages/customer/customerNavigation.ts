export const SIDEBAR = [
  { key: 'me', label: 'My Account', icon: 'profile', to: '/customer/me' },
  { key: 'home', label: 'Home', icon: 'dashboard', to: '/customer' },
  { key: 'new', label: 'New Event', icon: 'plus', to: '/customer/events/new' },
  { key: 'discovery', label: 'Discover', icon: 'star', to: '/customer/discovery' },
  { key: 'nearby', label: 'Nearby services', icon: 'vendors', to: '/customer/nearby' },
  { key: 'aura', label: 'Aura+', icon: 'aura', to: '/customer/aura' },
  { key: 'events', label: 'My Events', icon: 'events', to: '/customer/events' },
  { key: 'messages', label: 'Updates', icon: 'message', to: '/customer/updates', badge: true },
  { key: 'proposals', label: 'Event Proposals', icon: 'documents', to: '/customer/go/proposals' },
  { key: 'quotes', label: 'Plans & Quotes', icon: 'quotes', to: '/customer/go/quotes' },
  { key: 'bookings', label: 'Bookings', icon: 'bookings', to: '/customer/go/bookings' },
  { key: 'payments', label: 'Payments', icon: 'payments', to: '/customer/go/payments' },
  { key: 'vendors', label: 'My Vendors', icon: 'vendors', to: '/customer/go/vendors' },
  { key: 'timeline', label: 'Event Timeline', icon: 'calendar', to: '/customer/go/timeline' },
  { key: 'documents', label: 'Documents', icon: 'documents', to: '/customer/documents' },
  { key: 'favorites', label: 'Saved items', icon: 'star', to: '/customer/favorites' },
  { key: 'settings', label: 'Settings', icon: 'settings', to: '/customer/settings' },
];

export const SIDEBAR_GROUPS = [
  { label: 'Workspace', keys: ['home', 'events', 'aura', 'messages', 'me'] },
  { label: 'Explore & plan', keys: ['new', 'nearby', 'discovery'] },
  { label: 'Current Event', keys: ['proposals', 'quotes', 'bookings', 'payments', 'vendors', 'timeline'] },
  { label: 'Library', keys: ['documents', 'favorites', 'settings'] },
];
export const SIDEBAR_BY_KEY: Record<string, (typeof SIDEBAR)[number]> = Object.fromEntries(SIDEBAR.map((item) => [item.key, item]));
