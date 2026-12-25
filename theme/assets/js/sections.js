// Headings that link to themselves, the "In this article" list, and footnotes. Addresses (ids) stay as Ghost wrote
// them wherever they can, so links made under another theme keep working.
import {copy, say, share} from 'share';

const content = document.querySelector('.gh-content');
const status = document.querySelector('main > article > [role=status]');
const contents = document.querySelector('.opening .contents');
const touch = matchMedia('(pointer: coarse)');
const wide = matchMedia('(min-width: 800px)');
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');

/**
 * Ghost repeats addresses between Markdown cards. This gives each later heading or footnote the next free number.
 * Footnotes also make way for anything else with their address.
 */
function uniqueIds() {
  const taken = new Set();
  for (const place of content.querySelectorAll(':is(h1, h2, h3, h4, h5, h6, .footnote-item, .footnote-ref a)[id]:not([id=""])')) {
    const {id} = place;
    const note = place.matches('.footnote-item, .footnote-ref a');
    for (let number = 1; taken.has(place.id) || (note && document.getElementById(place.id) !== place); number++) {
      if (!document.getElementById(`${id}-${number}`)) place.id = `${id}-${number}`;
    }
    taken.add(place.id);
  }
}

// Before uniqueIds changes the addresses. A card's notes are in the next list after the number, or in the number's own
// when a note cites another.
const lists = [...content.querySelectorAll('.footnotes')];
const footnotes = [...content.querySelectorAll('.footnote-ref a[id]')].map(number => {
  const list = number.closest('.footnotes') ?? lists.find(list => number.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING);
  return {number, note: list?.querySelector(`.footnote-item[id="${number.hash.slice(1)}"]`)};
}).filter(({note}) => note?.querySelector('.footnote-backref'));

uniqueIds();

/** A heading's words on one line, as in contents-list.hbs. */
function words(heading) {
  const clone = heading.cloneNode(true);
  for (const part of clone.querySelectorAll('br, img, .footnote-ref')) part.replaceWith(part.localName === 'br' ? ' ' : part.alt ?? '');
  return clone.textContent.trim();
}

// Not those in cards or in the members-only message.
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
    // Without ?ref=newsletter and the like.
    const url = location.origin + location.pathname + link.hash;
    const result = touch.matches ? await share(url, title) : await copy(url);
    if (result === 'shared') return;
    say(result, status.dataset[result], word => {
      link.dataset.hint = word ?? status.dataset.copy;
      if (word) link.dataset.said = result;
      else delete link.dataset.said;
    });
  });
}

/* Arriving ----------------------------------------------------------------------------------------------- */

/** Highlights a heading, a note or a footnote number. */
function arrive(place) {
  content.querySelector('.arrived')?.classList.remove('arrived');
  // Starts the highlight again if it is on this one.
  place.getBoundingClientRect();
  place.classList.add('arrived');
}
content.addEventListener('animationend', ({target}) => target.classList.remove('arrived'));

/** An address may be written with letters or with their %-codes. */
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
  // Unless the browser found it by itself.
  if (!place.matches(':target')) place.scrollIntoView();
}
addEventListener('hashchange', () => {
  // The browser's Back, from a note. It has scrolled already.
  const number = places.find(({id}) => id === history.state?.footnote);
  if (number) arrive(number);
  else goToPlace();
});
// After a reload or a return, the reader is where they left off.
if (performance.getEntriesByType('navigation')[0]?.type === 'navigate') goToPlace();

/* Footnotes ---------------------------------------------------------------------------------------------- */

for (const {number, note} of footnotes) {
  // Ghost writes the second [1] as [1:1].
  const digits = number.textContent.replace(/:.*|\D/g, '');
  number.textContent = `[${digits}]`;
  number.ariaLabel = status.dataset.note.replace('%', digits);
  number.href = `#${note.id}`;

  // Ghost has an arrow for every number. One is enough: it follows the number the reader came from.
  const [back, ...others] = note.querySelectorAll('.footnote-backref');
  for (const other of others) other.remove();
  if (!back.ariaLabel) {
    back.textContent = status.dataset.back;
    back.ariaLabel = status.dataset.backTo.replace('%', digits);
    back.href = `#${number.id}`;
    back.addEventListener('click', event => {
      const number = document.getElementById(back.hash.slice(1));
      // Otherwise Safari draws a focus ring after a tap.
      if (event.detail) number.focus({preventScroll: true, focusVisible: false});
      // Here too, because the address may be this one already.
      arrive(number);
    });
  }

  number.addEventListener('click', () => {
    back.href = `#${number.id}`;
    // "Back" puts the number where it is in the window now.
    number.style.scrollMarginTop = `min(${number.getBoundingClientRect().top}px, 80svh)`;
    history.replaceState({...history.state, footnote: number.id}, '');
    arrive(note);
  });
}

/* In this article ---------------------------------------------------------------------------------------- */

if (contents) {
  const links = contents.querySelectorAll('a');
  for (const [index, heading] of headings.filter(heading => heading.localName === 'h2' && words(heading)).entries()) {
    const link = links[index];
    link.href = `#${heading.id}`;
    link.addEventListener('click', () => {
      arrive(heading);
      if (lessMotion.matches) return;
      // For this step only, not for going back.
      document.documentElement.style.scrollBehavior = 'smooth';
      setTimeout(() => document.documentElement.style.scrollBehavior = '');
    });
  }

  // On a desktop there is nothing to fold.
  const summary = contents.querySelector('summary');
  summary.tabIndex = wide.matches ? -1 : 0;
  wide.addEventListener('change', () => {
    contents.open = wide.matches;
    summary.tabIndex = wide.matches ? -1 : 0;
  });
}
