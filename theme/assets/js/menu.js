// Keeps the keyboard and screen readers in the menu, which is a popover.
const menu = document.getElementById('site_menu');
const sheet = menu.querySelector('.sheet');
const phone = matchMedia('(max-width: 799px)');
let outside = [];

const close = () => menu.hidePopover?.();

// The page can't scroll behind the menu or an open image. Its scrollbar's room stays.
addEventListener('beforetoggle', ({newState}) => {
  const {documentElement: root} = document;
  if (newState === 'open') root.style.scrollbarGutter = innerWidth > root.clientWidth ? 'stable' : '';
}, true);
menu.addEventListener('beforetoggle', ({newState}) => {
  if (newState === 'open') return;
  // Now, so that focus can go back to the Menu button.
  for (const element of outside) element.inert = false;
  outside = [];
});
menu.addEventListener('toggle', ({newState}) => {
  // It may be closed again by now.
  if (newState !== 'open' || !menu.matches(':popover-open')) return;
  outside = [...document.body.children].filter(element => element !== menu && !element.inert);
  for (const element of outside) element.inert = true;
  cutARow();
});

/** Ends a menu that doesn't fit halfway through a row, to show there are more. */
function cutARow() {
  sheet.style.maxHeight = '';
  sheet.classList.remove('tight');
  const overflows = () => sheet.scrollHeight > sheet.clientHeight;
  if (!overflows()) return;
  sheet.scrollTop = 0;
  const fold = () => sheet.querySelector('.sheet-end').getBoundingClientRect().top;
  const rows = [...sheet.querySelectorAll('nav a, .scheme span')].map(row => ({row, style: getComputedStyle(row)}));
  // If only what follows the links is out of view, moving them closer together makes room.
  const last = rows.findLast(({row}) => row.matches('a'));
  if (last && last.row.getBoundingClientRect().bottom - parseFloat(last.style.paddingBottom) <= fold()) {
    sheet.classList.add('tight');
    if (!overflows()) return;
  }
  const middle = rows
    .map(({row, style}) => row.getBoundingClientRect().top + parseFloat(style.paddingTop) + parseFloat(style.lineHeight) / 2)
    .findLast(top => top <= fold());
  if (middle) sheet.style.maxHeight = `${sheet.clientHeight - (fold() - middle)}px`;
}

addEventListener('resize', () => {
  if (outside.length) cutARow();
});
phone.addEventListener('change', close);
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
