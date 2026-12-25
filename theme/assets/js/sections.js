// Headings that link to themselves, the "In this article" list, and footnotes. Ghost gives every heading its address
// (its id), so links made under another theme keep working.
import {copy, share} from 'share';

const content = document.querySelector('.gh-content');
const status = document.querySelector('main > article > [role=status]');
const contents = document.querySelector('.opening .contents');
const touch = matchMedia('(pointer: coarse)');
const wide = matchMedia('(min-width: 800px)');
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');

/**
 * Ghost numbers repeated headings, except those in Markdown cards, and starts footnotes from 1 in each card. This gives
 * each later one the next free number. Notes also make way for whatever else has their address.
 */
export function uniqueIds(root) {
  const taken = new Set();
  for (const place of root.querySelectorAll(':is(h1, h2, h3, h4, h5, h6, .footnote-item, .footnote-ref a)[id]:not([id=""])')) {
    const {id} = place;
    const note = place.matches('.footnote-item, .footnote-ref a');
    for (let number = 1; taken.has(place.id) || (note && document.getElementById(place.id) !== place); number++) {
      if (!document.getElementById(`${id}-${number}`)) place.id = `${id}-${number}`;
    }
    taken.add(place.id);
  }
}

// Which note each footnote number leads to, while they have the addresses Ghost gave them. The notes of a card come
// after its text, so they are in the next list, or in the same one if a note cites another.
const lists = [...content.querySelectorAll('.footnotes')];
const footnotes = [...content.querySelectorAll('.footnote-ref a[id]')].map(number => {
  const list = number.closest('.footnotes') ?? lists.find(list => number.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING);
  return {number, note: list?.querySelector(`.footnote-item[id="${number.hash.slice(1)}"]`)};
}).filter(({note}) => note?.querySelector('.footnote-backref'));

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

/** Highlights a heading, a note or a footnote number. article.css fades it. */
function arrive(place) {
  content.querySelector('.arrived')?.classList.remove('arrived');
  // Lets the highlight start again on the same one.
  place.getBoundingClientRect();
  place.classList.add('arrived');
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

const places = [...headings, ...footnotes.flatMap(({number, note}) => [number, note])];

function goToPlace() {
  const id = letters(location.hash.slice(1));
  const place = places.find(place => place.id === id || letters(place.id) === id);
  if (!place) return;
  arrive(place);
  // The browser has been there already, unless the place only now got this address or the %-codes differ.
  if (!place.matches(':target')) place.scrollIntoView();
}
addEventListener('hashchange', () => {
  // Back from a note with the browser's own button, which has scrolled to where the reader was.
  const number = places.find(({id}) => id === history.state?.footnote);
  if (number) arrive(number);
  else goToPlace();
});
// Not when the page is reloaded, or returned to: then the reader is where they left off.
if (performance.getEntriesByType('navigation')[0]?.type === 'navigate') goToPlace();

/* Footnotes ---------------------------------------------------------------------------------------------- */

for (const {number, note} of footnotes) {
  // Ghost writes the second [1] as [1:1].
  const digits = number.textContent.replace(/:.*|\D/g, '');
  number.textContent = `[${digits}]`;
  number.ariaLabel = status.dataset.note.replace('%', digits);
  number.href = `#${note.id}`;

  // One way back, to the number the reader came from. Ghost has an arrow for every number.
  const [back, ...others] = note.querySelectorAll('.footnote-backref');
  for (const other of others) other.remove();
  if (!back.ariaLabel) {
    back.textContent = status.dataset.back;
    back.ariaLabel = status.dataset.backTo.replace('%', digits);
    back.href = `#${number.id}`;
    back.addEventListener('click', event => {
      const number = document.getElementById(back.hash.slice(1));
      // The browser gives it focus too, and Safari would then draw a ring around it after a tap.
      if (event.detail) number.focus({preventScroll: true, focusVisible: false});
      // The address may be this one already.
      arrive(number);
    });
  }

  number.addEventListener('click', () => {
    back.href = `#${number.id}`;
    // Going back puts the number where it is in the window now, among the same lines.
    number.style.scrollMarginTop = `min(${number.getBoundingClientRect().top}px, 80svh)`;
    history.replaceState({...history.state, footnote: number.id}, '');
    arrive(note);
  });
}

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
