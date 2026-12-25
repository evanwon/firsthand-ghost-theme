// Keeps about the room Ghost's comments need until they arrive, so that nothing jumps.
const area = document.querySelector('.comments-area');
const heading = document.querySelector('.comments h2');

// Ghost swaps a script in the heading for the number of comments, or nothing.
function makeRoom() {
  if (heading.querySelector('script')) return;
  const comments = Number(heading.querySelector('.count')?.textContent ?? 0);
  // The box to write in, and a windowful of comments.
  area.style.setProperty('--room', `${230 + 160 * Math.min(comments, 5)}px`);
}
new MutationObserver(makeRoom).observe(heading, {childList: true});
makeRoom();

// Ghost says when they are there. The frame's height can come later.
const sizes = new ResizeObserver(([{target}]) => {
  const inside = target.contentDocument?.querySelector('[data-loaded=true]');
  if (!inside || Math.abs(inside.offsetHeight - target.offsetHeight) > 2) return;
  area.classList.add('there');
  sizes.disconnect();
});
new MutationObserver((_, observer) => {
  const frame = area.querySelector('iframe');
  if (!frame) return;
  observer.disconnect();
  sizes.observe(frame);
}).observe(area, {childList: true, subtree: true});
