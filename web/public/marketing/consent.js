(() => {
  const key = 'starvnt_marketing_analytics_v1';
  const panel = document.getElementById('analytics-consent');
  const safeLocation = location.origin + location.pathname;
  let enabled = false;
  let loaded = false;
  let initialized = false;

  function track(event, extra = {}) {
    if (!enabled) return;
    window.dataLayer.push({ event, page_location: safeLocation, page_path: location.pathname, ...extra });
  }

  function apply(allow) {
    enabled = allow;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('consent', initialized ? 'update' : 'default', {
      analytics_storage: allow ? 'granted' : 'denied',
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    });
    initialized = true;
    if (allow && !loaded) {
      loaded = true;
      // Public marketing page events never include query strings or form values.
      window.gtag('set', { page_location: safeLocation });
      window.dataLayer.push({ page_location: safeLocation, page_path: location.pathname });
      window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-PWG3DN52';
      document.head.appendChild(script);
      track('starvnt_marketing_page_view');
    }
  }

  let stored = null;
  try { stored = localStorage.getItem(key); } catch { /* Storage can be unavailable. */ }
  apply(stored === 'accepted');
  if (panel) panel.hidden = stored === 'accepted' || stored === 'rejected';

  document.querySelectorAll('[data-consent]').forEach(button => button.addEventListener('click', () => {
    const allow = button.dataset.consent === 'accept';
    try { localStorage.setItem(key, allow ? 'accepted' : 'rejected'); } catch { /* Keep the in-memory choice. */ }
    apply(allow);
    if (panel) panel.hidden = true;
  }));
  document.getElementById('analytics-settings')?.addEventListener('click', () => {
    if (!panel) return;
    panel.hidden = false;
    panel.querySelector('button')?.focus();
  });
  document.querySelectorAll('[data-action]').forEach(link => link.addEventListener('click', () => {
    track('starvnt_marketing_cta', { cta_name: link.dataset.action });
  }));
  document.querySelectorAll('.mobile nav a').forEach(link => link.addEventListener('click', () => {
    const menu = document.querySelector('.mobile');
    if (menu) menu.open = false;
  }));
  document.querySelector('.mobile')?.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const menu = document.querySelector('.mobile');
    if (menu) { menu.open = false; menu.querySelector('summary')?.focus(); }
  });
})();
