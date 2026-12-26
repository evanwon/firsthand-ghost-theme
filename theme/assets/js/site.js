// On every page: the menu, the reader's choice of light or dark, and the subscribe forms.

// The menu is a popover. This keeps the keyboard and screen readers in it.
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

// Light or dark. scheme-head.hbs applies the choice before the page is drawn.
const KEY = 'firsthand-scheme';
const root = document.documentElement;
const words = document.querySelectorAll('.scheme input');
const comments = document.querySelector('.comments-area');
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');

// A browser may refuse to store anything.
function remember(choice) {
  try {
    if (choice === 'device') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {}
}

function markCurrent() {
  for (const word of words) word.checked = word.value === (root.dataset.scheme ?? 'device');
}

// Ghost's comments take the page's colors again when a class here changes.
const recolorComments = () => comments?.classList.toggle('looked-again');
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolorComments);

function show(choice) {
  if (choice === 'light' || choice === 'dark') root.dataset.scheme = choice;
  else delete root.dataset.scheme;
  markCurrent();
  recolorComments();
}

document.addEventListener('change', ({target}) => {
  if (!target.closest('.scheme')) return;
  const choice = target.value;
  remember(choice);
  if (document.startViewTransition && !lessMotion.matches) {
    // `ready` fails when a second choice interrupts the fade.
    document.startViewTransition(() => show(choice)).ready.catch(() => {});
  } else {
    show(choice);
  }
});

// In another tab.
addEventListener('storage', ({key, newValue}) => {
  if (key === KEY || key === null) show(newValue);
});

// Back can show a page from before the choice.
addEventListener('pageshow', ({persisted}) => {
  if (!persisted) return;
  try {
    show(localStorage.getItem(KEY));
  } catch {}
});

markCurrent();

// Ghost ignores a second click while it sends a form, so the browser would load the page again.
document.addEventListener('submit', event => {
  if (event.target.matches('.signup.loading')) event.preventDefault();
});
