/* Customer Offers only. Access token remains in memory; refresh uses the existing HttpOnly Customer session. */
(() => {
  const root = document.getElementById('coupon-registration');
  if (!root) return;
  const message = document.getElementById('coupon-message');
  const login = document.getElementById('coupon-login');
  const form = document.getElementById('coupon-form');
  const receipt = document.getElementById('coupon-receipt');
  const refresh = document.getElementById('coupon-refresh');
  const submit = form.querySelector('button');
  const terms = document.getElementById('coupon-accept');
  let token = null, campaign = null, busy = false;
  const api = ['localhost', '127.0.0.1'].includes(location.hostname) ? location.origin : 'https://app.starvnt.com';
  async function call(path, options = {}) {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(`${api}/api${path}`, { credentials: 'include', ...options, signal: controller.signal, headers: { 'Content-Type': 'application/json', 'X-Starvnt-Surface': 'CUSTOMER', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
      const data = await response.json();
      if (!response.ok) { const error = new Error(data.message || data.error || 'Could not complete this request. Please retry.'); error.status = response.status; throw error; }
      return data;
    } finally { clearTimeout(timer); }
  }
  function show(registration) {
    receipt.replaceChildren();
    receipt.hidden = !registration;
    form.hidden = !!registration;
    if (!registration) { submit.disabled = !campaign?.registrationOpen; message.textContent = campaign?.registrationOpen ? 'Accept the campaign conditions to generate your Coupon ID. Registration does not award a reward.' : 'New registrations are currently paused.'; return; }
    const line = (tag, value) => { const element = document.createElement(tag); element.textContent = value; receipt.appendChild(element); };
    line('h3', 'Your Lucky Coupon ID'); line('strong', registration.code);
    line('p', { REGISTERED: 'Registered · Visit our office for identity and eligibility verification.', VERIFIED: 'Office verified · Awaiting an approved reward and separate office redemption.', REDEEMED: 'Office redemption recorded · Your approved reward is listed below.' }[registration.status] || registration.status);
    if (registration.reward) {
      const reward = registration.reward;
      line('h3', reward.name);
      if (reward.discountPercent) line('p', `${reward.discountPercent}% OFF the specified eligible services only.`);
      if (reward.destination) line('p', `Destination: ${reward.destination}`);
      if (reward.provider) line('p', `Finance provider: ${reward.provider}`);
      line('p', reward.serviceScope); line('p', reward.conditions);
      line('p', `Reward valid until ${new Date(reward.validUntil).toLocaleString('en-IN')}${new Date(reward.validUntil) <= new Date() ? ' · Expired' : ''}`);
      line('p', 'Continue with an office wedding consultation, written quotation, booking and payment. This receipt does not mean a booking is paid.');
    }
    line('p', 'Bring this Coupon ID to STARVNT ENTERTAINMENT, 448, Michael Nagar, Madhyamgram, Kolkata – 700133. Non-transferable; no cash exchange.');
    const next = document.createElement('a'); next.href = '/?plan=true'; next.className = 'offer-button secondary'; next.textContent = 'Plan your wedding / consultation'; receipt.appendChild(next);
    message.textContent = 'Your saved Customer coupon is up to date.';
  }
  async function load() {
    if (busy) return;
    busy = true; refresh.disabled = true; submit.disabled = true; message.textContent = 'Loading your Customer coupon…';
    try {
      campaign = await call('/wedding-offers/campaign');
      try {
        const session = await call('/auth/refresh', { method: 'POST' });
        if (session.user?.accountType !== 'CUSTOMER') { login.hidden = false; form.hidden = true; receipt.hidden = true; message.textContent = 'Sign in with a Customer account to register for this offer.'; return; }
        token = session.accessToken;
      } catch (error) {
        token = null;
        if ([401, 403].includes(error.status)) { login.hidden = false; form.hidden = true; receipt.hidden = true; message.textContent = 'Sign in or create your STARVNT Customer account to register. Digital Invitations use a separate service.'; return; }
        throw error;
      }
      login.hidden = true;
      show((await call('/customer/wedding-offers')).registration);
    } catch (error) { message.textContent = error.name === 'AbortError' ? 'The request took too long. Please retry.' : error.message; form.hidden = true; }
    finally { busy = false; refresh.disabled = false; }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !terms.checked || !campaign) return;
    busy = true; submit.disabled = true; refresh.disabled = true; message.textContent = 'Creating your Coupon ID…';
    try { show((await call('/customer/wedding-offers/register', { method: 'POST', body: JSON.stringify({ acceptedTerms: true, termsVersion: campaign.termsVersion }) })).registration); }
    catch (error) { message.textContent = error.name === 'AbortError' ? 'Could not confirm registration. Use Refresh: if saved, the same Coupon ID will appear.' : error.message; if (error.status === 401) { login.hidden = false; form.hidden = true; } }
    finally { busy = false; submit.disabled = !campaign.registrationOpen; refresh.disabled = false; }
  });
  refresh.addEventListener('click', load);
  // Keep marketing loads lightweight; retrieve private account data only when the registration panel is approached.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); load(); } }, { rootMargin: '200px' });
    observer.observe(root);
  } else load();
})();
