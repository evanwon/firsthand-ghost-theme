// Ghost's own script sends the subscribe forms. This improves what it says, and what a second click does.

// Most of Ghost's errors come down to "Failed to send magic link email". These tell the reader more: how long
// to wait (a number, in every language), or that an address like theirs isn't accepted.
const USEFUL = /\d|too many|restricted/i;

for (const form of document.querySelectorAll('.signup')) {
  const message = form.querySelector('[data-members-error]');
  new MutationObserver(() => {
    if (form.classList.contains('error') && !USEFUL.test(message.textContent)) message.textContent = form.dataset.failed;
  }).observe(form, {attributeFilter: ['class']});

  // Ghost ignores the form while it is sending, so a second click would load the page again.
  form.addEventListener('submit', event => {
    if (form.classList.contains('loading')) event.preventDefault();
  });
}
