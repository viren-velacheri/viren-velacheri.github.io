/* The existing email links remain available when the website inbox is offline. */
(() => {
  'use strict';

  const form = document.querySelector('[data-contact-form]');
  const availability = document.querySelector('[data-contact-availability]');
  const status = form?.querySelector('[data-contact-status]');
  const submit = form?.querySelector('[data-contact-submit]');
  const fields = form?.querySelector('fieldset');
  if (!form || !availability || !status || !submit || !fields) return;

  let startedAt = 0;
  let pending = false;

  function endpoint(path) {
    const value = window.PortfolioBackend?.url?.(path);
    if (!value) throw new Error('The website inbox is unavailable.');
    const url = new URL(value, window.location.href);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('The website inbox is unavailable.');
    return url;
  }

  function options(url, extra = {}) {
    return {
      credentials: url.origin === window.location.origin ? 'same-origin' : 'omit',
      mode: 'cors',
      cache: 'no-store',
      ...extra
    };
  }

  async function request(url, extra, timeout) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, options(url, { ...extra, signal: controller.signal }));
      const type = response.headers.get('content-type') || '';
      const body = type.toLowerCase().includes('application/json') ? await response.json() : null;
      return { response, body };
    } finally {
      window.clearTimeout(timer);
    }
  }

  async function checkAvailability() {
    try {
      const { response, body } = await request(endpoint('/api/health'), { method: 'GET' }, 2000);
      if (!response.ok || body?.ok !== true || body?.features?.contact !== true) throw new Error('Unavailable');
      startedAt = Date.now();
      availability.hidden = true;
      form.hidden = false;
    } catch (_) {
      form.hidden = true;
      availability.textContent = 'The contact form is unavailable right now. You can still email me below.';
      availability.hidden = false;
    }
  }

  form.addEventListener('input', (event) => {
    if (typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity('');
    if (!pending) {
      status.textContent = '';
      status.removeAttribute('data-state');
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending) return;
    for (const field of form.querySelectorAll('[required]')) {
      field.setCustomValidity(field.value.trim() ? '' : 'Please complete this field.');
    }
    if (!form.reportValidity()) return;

    const values = new FormData(form);
    const payload = Object.fromEntries(['name', 'email', 'subject', 'message', 'website']
      .map((name) => [name, String(values.get(name) || '').trim()]));
    // Give autofill the same brief settling time as a manually completed form.
    if (!startedAt || Date.now() - startedAt > 23 * 60 * 60 * 1000) startedAt = Date.now();
    payload.startedAt = startedAt;
    pending = true;
    fields.disabled = true;
    submit.disabled = true;
    form.setAttribute('aria-busy', 'true');
    submit.textContent = 'Sending…';
    status.removeAttribute('data-state');
    status.textContent = 'Saving your message to my inbox…';

    try {
      const remaining = 2100 - (Date.now() - startedAt);
      if (remaining > 0) await new Promise((resolve) => window.setTimeout(resolve, remaining));
      const { response, body } = await request(endpoint('/api/contact'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }, 12000);
      if (response.status === 201 && body?.ok === true) {
        form.reset();
        startedAt = Date.now();
        status.dataset.state = 'success';
        status.textContent = 'Your message was saved to my inbox. Thank you.';
      } else if (response.status === 429) {
        status.dataset.state = 'error';
        status.textContent = 'Too many messages have been sent recently. Please try again later or email me below.';
      } else {
        status.dataset.state = 'error';
        const error = typeof body?.error === 'string' ? body.error.trim().slice(0, 240) : '';
        status.textContent = error
          ? `${error} Your message is still here.`
          : 'I couldn’t confirm your message was saved. Your text is still here. Please try again or email me below.';
      }
    } catch (_) {
      status.dataset.state = 'error';
      status.textContent = 'I couldn’t confirm your message was saved. Your text is still here. Please try again or email me below.';
    } finally {
      pending = false;
      fields.disabled = false;
      submit.disabled = false;
      submit.textContent = 'Send message';
      form.removeAttribute('aria-busy');
    }
  });

  checkAvailability();
})();
