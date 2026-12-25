// Ghost's comments arrive late, in a frame that grows. Until then this keeps about as much room as they will need, so
// that what follows them doesn't jump.
const area = document.querySelector('.comments-area');
const heading = document.querySelector('.comments h2');

// Ghost swaps a script in the heading for the number of comments, or for nothing.
function makeRoom() {
  if (heading.querySelector('script')) return;
  const comments = Number(heading.querySelector('.count')?.textContent ?? 0);
  // The box to write in, and as many comments as a window shows.
  area.style.setProperty('--room', `${230 + 160 * Math.min(comments, 5)}px`);
}
new MutationObserver(makeRoom).observe(heading, {childList: true});
makeRoom();

// They are there when Ghost says so and the frame is as high as they are.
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
