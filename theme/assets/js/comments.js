// Ghost draws its comments in a frame that starts small and grows when they arrive. Until then, this keeps about as
// much room as they will need, so that what follows them doesn't jump.
const area = document.querySelector('.comments-area');
const heading = document.querySelector('.comments h2');

// Ghost swaps a script in the heading for the number of comments, or for nothing when there are none.
function makeRoom() {
  if (heading.querySelector('script')) return;
  const comments = Number(heading.querySelector('.count')?.textContent ?? 0);
  // The box to write in, and the first few comments. What comes after those is below the window.
  area.style.setProperty('--room', `${230 + 160 * Math.min(comments, 5)}px`);
}
new MutationObserver(makeRoom).observe(heading, {childList: true});
makeRoom();

// The comments are there once Ghost says so and has made the frame as high as they are.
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
