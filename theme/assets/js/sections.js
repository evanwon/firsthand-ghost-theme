// Headings that link to themselves, and the "In this article" list. Ghost gives every heading its address (its id),
// so links made under another theme keep working.
import {copy, share} from 'share';

const content = document.querySelector('.gh-content');
const status = document.querySelector('main > article > [role=status]');
const contents = document.querySelector('.opening .contents');
const touch = matchMedia('(pointer: coarse)');
const wide = matchMedia('(min-width: 800px)');
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** Ghost numbers repeated headings, except those in Markdown cards. This gives each later one the next free number. */
export function uniqueIds(root) {
  const taken = new Set();
  for (const heading of root.querySelectorAll(':is(h1, h2, h3, h4, h5, h6)[id]:not([id=""])')) {
    const {id} = heading;
    for (let number = 1; taken.has(heading.id); number++) {
      if (!document.getElementById(`${id}-${number}`)) heading.id = `${id}-${number}`;
    }
    taken.add(heading.id);
  }
}

uniqueIds(content);

/** A heading's words on one line, with the alt text of its images. contents-list.hbs does the same. */
function words(heading) {
  const clone = heading.cloneNode(true);
  for (const part of clone.querySelectorAll('br, img')) part.replaceWith(part.alt ?? ' ');
  return clone.textContent.trim();
}

// The ones in the article itself, not in its cards or in the members-only message.
const headings = [...content.querySelectorAll(':scope > :is(h1, h2, h3, h4, h5, h6)[id]:not([id=""])')];

/* Copying and sharing ------------------------------------------------------------------------------------ */

for (const heading of headings) {
  const title = words(heading);
  const link = document.createElement('a');
  link.className = 'section-link';
  link.href = `#${heading.id}`;
  link.dataset.hint = status.dataset.copy;
  // A link can't be in another one: such a heading gets a small link after its words.
  const mixed = heading.querySelector('a, button');
  if (mixed) heading.ariaLabel = title;
  else link.append(...heading.childNodes);
  if (mixed || !title) link.ariaLabel = status.dataset.copySection;
  heading.append(link);

  link.addEventListener('click', async event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.replaceState(history.state, '', link.hash);
    arrive(heading);
    // Without what brought this reader here, such as ?ref=newsletter.
    const url = location.origin + location.pathname + link.hash;
    const result = touch.matches ? await share(url, title) : await copy(url);
    if (result !== 'shared') say(link, result);
  });
}

let silence;
/** Shows what happened in place of "Copy link", for a moment. */
function say(link, result) {
  silence?.();
  link.dataset.hint = status.textContent = status.dataset[result];
  link.dataset.said = result;
  const timer = setTimeout(() => silence(), result === 'copied' ? 2000 : 6000);
  silence = () => {
    clearTimeout(timer);
    link.dataset.hint = status.dataset.copy;
    delete link.dataset.said;
    status.textContent = '';
  };
}

/* Arriving ----------------------------------------------------------------------------------------------- */

/** Highlights a heading. article.css fades it. */
function arrive(heading) {
  content.querySelector('.arrived')?.classList.remove('arrived');
  // Lets the highlight start again on the same heading.
  heading.getBoundingClientRect();
  heading.classList.add('arrived');
}
content.addEventListener('animationend', ({target}) => target.classList.remove('arrived'));

/** An address can be written with its letters or with their %-codes, which Ghost uses. */
const letters = id => {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
};

function goToSection() {
  const id = letters(location.hash.slice(1));
  const heading = headings.find(heading => heading.id === id || letters(heading.id) === id);
  if (!heading) return;
  arrive(heading);
  // The browser has been there already, unless the heading only now got this address or the %-codes differ.
  if (!heading.matches(':target')) heading.scrollIntoView();
}
addEventListener('hashchange', goToSection);
// Not when the page is reloaded, or returned to: then the reader is where they left off.
if (performance.getEntriesByType('navigation')[0]?.type === 'navigate') goToSection();

/* In this article ---------------------------------------------------------------------------------------- */

// contents-list.hbs has made the list.
if (contents) {
  const links = contents.querySelectorAll('a');
  for (const [index, heading] of headings.filter(heading => heading.localName === 'h2' && words(heading)).entries()) {
    const link = links[index];
    link.href = `#${heading.id}`;
    link.addEventListener('click', () => {
      // The address may be this one already.
      arrive(heading);
      if (lessMotion.matches) return;
      // For this step only: going back, or arriving from elsewhere, is not a ride through the article.
      document.documentElement.style.scrollBehavior = 'smooth';
      setTimeout(() => document.documentElement.style.scrollBehavior = '');
    });
  }

  // There is nothing to fold in the margin of a desktop, so the keyboard passes over it.
  const summary = contents.querySelector('summary');
  summary.tabIndex = wide.matches ? -1 : 0;
  wide.addEventListener('change', () => {
    contents.open = wide.matches;
    summary.tabIndex = wide.matches ? -1 : 0;
  });
}
