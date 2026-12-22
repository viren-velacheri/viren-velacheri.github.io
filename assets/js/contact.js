/* Keep native form submission and the provider's spam check intact. */
(() => {
  'use strict';

  const form = document.querySelector('[data-contact-form]');
  const status = form?.querySelector('[data-contact-status]');
  const subject = form?.elements.namedItem('subject');
  const email = form?.elements.namedItem('email');
  const honey = form?.elements.namedItem('_honey');
  const emailSubject = form?.elements.namedItem('_subject');
  if (!form || !status || !subject || !email || !honey || !emailSubject) return;

  form.addEventListener('input', (event) => {
    if (typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity('');
    status.textContent = '';
    status.removeAttribute('data-state');
  });

  form.addEventListener('submit', (event) => {
    for (const field of form.querySelectorAll('[required]')) {
      field.setCustomValidity(field.value.trim() ? '' : 'Please complete this field.');
    }
    if (!form.reportValidity()) {
      event.preventDefault();
      return;
    }
    if (honey.value !== '') {
      event.preventDefault();
      status.dataset.state = 'error';
      status.textContent = 'Your message could not be submitted. Please use email below.';
      return;
    }

    for (const name of ['name', 'email', 'subject', 'message']) {
      const field = form.elements.namedItem(name);
      if (field) field.value = field.value.trim();
    }
    const topic = subject.value.replace(/[\r\n]+/g, ' ').trim();
    emailSubject.value = topic ? `Portfolio message: ${topic}` : 'A message from your portfolio';

    // FormSubmit also accepts the ordinary email field when JavaScript is unavailable.
    let replyTo = form.elements.namedItem('_replyto');
    if (!replyTo) {
      replyTo = document.createElement('input');
      replyTo.type = 'hidden';
      replyTo.name = '_replyto';
      form.append(replyTo);
    }
    replyTo.value = email.value;
    status.textContent = '';
    status.removeAttribute('data-state');
    // A valid submission proceeds as a normal browser POST. Delivery is not assumed here.
  });
})();
