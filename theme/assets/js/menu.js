// Keeps the keyboard and screen readers in the menu, which is a popover.
const menu = document.getElementById('site_menu');
let outside = [];

const close = () => menu.hidePopover?.();

// The page can't scroll behind the menu or an open image. Its scrollbar's room stays.
addEventListener('beforetoggle', ({newState}) => {
  const {documentElement: root} = document;
  if (newState === 'open') root.style.scrollbarGutter = innerWidth > root.clientWidth ? 'stable' : '';
}, true);
// Not on `toggle`, which is later: a quick Tab would reach the page.
menu.addEventListener('beforetoggle', ({newState}) => {
  for (const element of outside) element.inert = false;
  outside = newState === 'open' ? [...document.body.children].filter(element => element !== menu && !element.inert) : [];
  for (const element of outside) element.inert = true;
});
// It would open where it was last scrolled to.
menu.addEventListener('toggle', () => menu.querySelector('.sheet').scrollTop = 0);
matchMedia('(max-width: 799px)').addEventListener('change', close);
// A link can lead to Ghost's sign-in window, or the same page.
menu.addEventListener('click', event => {
  if (event.target.closest('a')) close();
});
// Back can show the page as it was left.
addEventListener('pagehide', close);
// Ghost's search would open under the menu or an open image. Captured, as Ghost keeps the key to itself.
addEventListener('keydown', ({key, ctrlKey, metaKey}) => {
  if (key !== 'k' || !(ctrlKey || metaKey)) return;
  close();
  document.querySelector('.viewer')?.close();
}, true);
