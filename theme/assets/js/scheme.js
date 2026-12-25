// The reader's choice of light or dark. scheme-head.hbs applies a remembered one before the page is drawn.
const KEY = 'firsthand-scheme';
const root = document.documentElement;
const words = document.querySelectorAll('.scheme input');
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

function show(choice) {
  if (choice === 'light' || choice === 'dark') root.dataset.scheme = choice;
  else delete root.dataset.scheme;
  markCurrent();
  document.dispatchEvent(new CustomEvent('firsthand:scheme'));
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

// The choice was made in another tab.
addEventListener('storage', ({key, newValue}) => {
  if (key === KEY || key === null) show(newValue);
});

// The Back button can bring back a page from before the choice.
addEventListener('pageshow', ({persisted}) => {
  if (!persisted) return;
  try {
    show(localStorage.getItem(KEY));
  } catch {}
});

markCurrent();

// Ghost's comments take their colors from the text around them, and look again when a class there changes.
const comments = document.querySelector('.comments-area');
if (comments) {
  const lookAgain = () => comments.classList.toggle('looked-again');
  document.addEventListener('firsthand:scheme', lookAgain);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', lookAgain);
}
