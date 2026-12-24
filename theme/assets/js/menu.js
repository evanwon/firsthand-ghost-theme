// The menu opens and closes by itself (it is a popover). While it is open, this keeps the keyboard and screen
// readers in it, by making the rest of the page inert.
const menu = document.getElementById('menu');
const sheet = menu.querySelector('.sheet');
const phone = matchMedia('(max-width: 799px)');
let outside = [];

const close = () => menu.hidePopover?.();

menu.addEventListener('beforetoggle', ({newState}) => {
  if (newState === 'open') {
    // The page can't scroll behind the menu. If that takes a scrollbar away, its room stays, so nothing moves.
    const {documentElement: root} = document;
    root.style.scrollbarGutter = innerWidth > root.clientWidth ? 'stable' : '';
    return;
  }
  // Before the menu closes, so that the focus can go back to the Menu button.
  for (const element of outside) element.inert = false;
  outside = [];
});
menu.addEventListener('toggle', ({newState}) => {
  // It can be closed again by the time this arrives.
  if (newState !== 'open' || !menu.matches(':popover-open')) return;
  outside = [...document.body.children].filter(element => element !== menu && !element.inert);
  for (const element of outside) element.inert = true;
  cutARow();
});

/** When the links don't all fit, ends the sheet halfway through one, so that it is clear there are more. */
function cutARow() {
  sheet.style.maxHeight = '';
  if (sheet.scrollHeight <= sheet.clientHeight) return;
  sheet.scrollTop = 0;
  const fold = sheet.querySelector('.sheet-end').getBoundingClientRect().top;
  const middles = [...sheet.querySelectorAll('nav a')].map(link => {
    const {paddingTop, lineHeight} = getComputedStyle(link);
    return link.getBoundingClientRect().top + parseFloat(paddingTop) + parseFloat(lineHeight) / 2;
  });
  const middle = middles.findLast(top => top <= fold);
  if (middle) sheet.style.maxHeight = `${sheet.clientHeight - (fold - middle)}px`;
}

addEventListener('resize', () => {
  if (outside.length) cutARow();
});
// Wide windows have no menu.
phone.addEventListener('change', close);
// A link in the menu can lead to Ghost's sign-in window, or to a place on the same page.
menu.addEventListener('click', event => {
  if (event.target.closest('a')) close();
});
// The Back button can bring the page back as it was left.
addEventListener('pagehide', close);
// Ghost's own shortcut for search, whose window would open under the menu. Ghost lets nobody after it hear the
// key, so this listens first.
addEventListener('keydown', ({key, ctrlKey, metaKey}) => {
  if (key === 'k' && (ctrlKey || metaKey)) close();
}, true);
