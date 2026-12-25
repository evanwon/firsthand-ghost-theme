// Ghost's own script sends the subscribe forms. This improves what it says, and what a second click does.

// The errors that help: how long to wait (a number, in every language), or an address that isn't accepted. The others
// come down to "Failed to send magic link email".
const USEFUL = /\d|too many|restricted/i;

for (const form of document.querySelectorAll('.signup')) {
  const message = form.querySelector('[data-members-error]');
  new MutationObserver(() => {
    if (form.classList.contains('error') && !USEFUL.test(message.textContent)) message.textContent = form.dataset.failed;
  }).observe(form, {attributeFilter: ['class']});

  // Ghost ignores a second click while it is sending, so the browser would load the page again.
  form.addEventListener('submit', event => {
    if (form.classList.contains('loading')) event.preventDefault();
  });
}
