// What Ghost's cards leave out for screen readers and the keyboard.
for (const image of document.querySelectorAll('.kg-nft-image')) image.alt = '';
// Safari's keyboard scrolls only what can have focus.
for (const table of document.querySelectorAll('.gh-content table')) if (table.scrollWidth > table.clientWidth) table.tabIndex = 0;
for (const card of document.querySelectorAll('.kg-toggle-card')) {
  const button = card.querySelector('button');
  const tell = () => { button.ariaExpanded = card.dataset.kgToggleState !== 'close'; };
  button.ariaLabel = card.querySelector('.kg-toggle-heading-text').textContent || button.ariaLabel;
  // Ghost's own listener is on the heading inside, so it comes first.
  card.addEventListener('click', tell);
  tell();
}

const words = document.querySelector('script[data-seek]').dataset;
for (const name in words) {
  for (const slider of document.querySelectorAll(`[class$=-${name}-slider]`)) slider.ariaLabel = words[name];
}

// Ghost hides Play and shows Pause in its place, and the focus would be lost with the button.
const hidden = button => button.className.includes('-hide');
const follow = new MutationObserver(changes => {
  const buttons = changes.map(({target}) => target).filter(target => target.matches('button'));
  if (hidden(document.activeElement) && buttons.includes(document.activeElement)) buttons.find(button => !hidden(button))?.focus();
});
for (const card of document.querySelectorAll('.kg-audio-card, .kg-video-card')) follow.observe(card, {subtree: true, attributeFilter: ['class']});
