// In articles and pages: links to headings, "In this article", footnotes, Copy buttons on code, and Share.
const content = document.querySelector('.gh-content');
const contents = document.querySelector('.opening .contents');
const status = document.querySelector('main > article > [role=status]');
const touch = matchMedia('(pointer: coarse)');
const wide = matchMedia('(min-width: 800px)');
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
// Without ?ref=newsletter and the like.
const address = location.origin + location.pathname;

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

async function share(url, title) {
  if (navigator.share) {
    try {
      await navigator.share({title, url});
      return 'shared';
    } catch (error) {
      // The reader closed the sheet.
      if (error.name === 'AbortError') return 'shared';
    }
  }
  return copy(url);
}

let silence;
/** Tells screen readers a word and shows it, until a moment later or the next word. */
function say(result, word, show) {
  silence?.();
  show(status.textContent = word);
  const timer = setTimeout(() => silence(), result === 'copied' ? 2000 : 6000);
  silence = () => {
    clearTimeout(timer);
    show();
    status.textContent = '';
  };
}

// Footnotes. Ghost starts numbering again in every Markdown card, so a number finds its note in the next list, before the
// ids change.
const lists = [...content.querySelectorAll('.footnotes')];
const footnotes = [...content.querySelectorAll('.footnote-ref a[id]')].map(number => {
  const list = number.closest('.footnotes') ?? lists.find(list => number.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING);
  return {number, note: list?.querySelector(`.footnote-item[id="${number.hash.slice(1)}"]`)};
}).filter(({note}) => note?.querySelector('.footnote-backref'));

// Ids stay as Ghost wrote them where they can, so old links work. Later ones that are the same get a number, and footnotes
// make way for anything else.
const taken = new Set();
for (const place of content.querySelectorAll(':is(h1, h2, h3, h4, h5, h6, .footnote-item, .footnote-ref a)[id]:not([id=""])')) {
  const {id} = place;
  const note = place.matches('.footnote-item, .footnote-ref a');
  for (let number = 1; taken.has(place.id) || (note && document.getElementById(place.id) !== place); number++) {
    if (!document.getElementById(`${id}-${number}`)) place.id = `${id}-${number}`;
  }
  taken.add(place.id);
}

for (const {number, note} of footnotes) {
  // Ghost writes the second [1] as [1:1].
  number.textContent = `[${number.textContent.replace(/:.*|\D/g, '')}]`;
  number.href = `#${note.id}`;
  // One of Ghost's arrows, to the number the reader came from.
  const [back, ...others] = note.querySelectorAll('.footnote-backref');
  for (const other of others) other.remove();
  if (back.textContent !== status.dataset.back) {
    back.textContent = status.dataset.back;
    back.href = `#${number.id}`;
  }
  number.addEventListener('click', () => back.href = `#${number.id}`);
}

// Headings, but not those in cards or in the members-only message.
const headings = [...content.querySelectorAll(':scope > :is(h1, h2, h3, h4, h5, h6)[id]:not([id=""])')];

function words(heading) {
  const clone = heading.cloneNode(true);
  for (const part of clone.querySelectorAll('br, img, .footnote-ref')) part.replaceWith(part.localName === 'br' ? ' ' : part.alt ?? '');
  return clone.textContent.trim();
}

if (contents) {
  // Folded on a phone, and always open in the margin of a desktop.
  const fold = () => {
    contents.open = wide.matches;
    contents.querySelector('summary').tabIndex = wide.matches ? -1 : 0;
  };
  fold();
  wide.addEventListener('change', fold);

  const list = contents.querySelector('ul');
  for (const heading of headings.filter(heading => heading.localName === 'h2')) {
    const link = document.createElement('a');
    link.href = `#${heading.id}`;
    link.textContent = words(heading);
    // An image without alt text has nothing to list.
    if (!link.textContent) continue;
    list.appendChild(document.createElement('li')).append(link);
    link.addEventListener('click', () => {
      arrive(heading);
      if (lessMotion.matches) return;
      // Not for going back.
      document.documentElement.style.scrollBehavior = 'smooth';
      setTimeout(() => document.documentElement.style.scrollBehavior = '');
    });
  }
  if (list.children.length < 3) contents.remove();
}

for (const heading of headings) {
  const title = words(heading);
  const link = document.createElement('a');
  link.className = 'section-link';
  link.href = `#${heading.id}`;
  link.dataset.hint = status.dataset.copy;
  // With a link in it, a heading gets a small one after its words.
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
    const url = address + link.hash;
    const result = touch.matches ? await share(url, title) : await copy(url);
    if (result === 'shared') return;
    say(result, status.dataset[result], word => {
      link.dataset.hint = word ?? status.dataset.copy;
      if (word) link.dataset.said = result;
      else delete link.dataset.said;
    });
  });
}

// Highlights the heading, note or number that the reader has come to.
function arrive(place) {
  content.querySelector('.arrived')?.classList.remove('arrived');
  // Starts it again if it is on this one.
  place.getBoundingClientRect();
  place.classList.add('arrived');
}
content.addEventListener('animationend', ({target}) => target.classList.remove('arrived'));

/** An id may be written with letters or their %-codes. */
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
addEventListener('hashchange', goToPlace);
// Not after a reload or a return.
if (performance.getEntriesByType('navigation')[0]?.type === 'navigate') goToPlace();

// A Copy button on every block of code.
for (const code of content.querySelectorAll('pre > code')) {
  // Before an owner's highlighter changes it, and without Markdown's last line break.
  const text = code.textContent.replace(/\n$/, '');
  if (!text.trim()) continue;

  const {codeCopy, codeCopied, codeFailed} = status.dataset;
  const pre = code.parentElement;
  const block = document.createElement('div');
  block.className = 'code';
  pre.replaceWith(block);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = codeCopy;
  block.append(pre, button);

  button.addEventListener('click', async () => {
    const result = await copy(text);
    if (result === 'failed') getSelection().selectAllChildren(block.firstChild);
    say(result, result === 'copied' ? codeCopied : codeFailed, word => button.textContent = word ?? codeCopy);
  });
}
// Safari's keyboard scrolls only what can have focus.
for (const wide of content.querySelectorAll('.code pre, table')) if (wide.scrollWidth > wide.clientWidth) wide.tabIndex = 0;

// Names that Ghost's cards leave out for screen readers.
for (const card of content.querySelectorAll('.kg-toggle-card')) {
  const button = card.querySelector('button');
  const tell = () => { button.ariaExpanded = card.dataset.kgToggleState !== 'close'; };
  button.ariaLabel = card.querySelector('.kg-toggle-heading-text').textContent || button.ariaLabel;
  // Ghost's own listener is on the heading inside, so it comes first.
  card.addEventListener('click', tell);
  tell();
}
for (const slider of content.querySelectorAll('[class$=-seek-slider]')) slider.ariaLabel = status.dataset.seek;
for (const slider of content.querySelectorAll('[class$=-volume-slider]')) slider.ariaLabel = status.dataset.volume;

// Without Ghost's share window (memberships, tips and recommendations are off, or its script is blocked), Share uses the
// browser's own.
const shareLink = document.querySelector('.share');
const shareWord = shareLink?.textContent;
shareLink?.addEventListener('click', async event => {
  if (document.getElementById('ghost-portal-root')) return;
  event.preventDefault();
  const url = document.querySelector('link[rel=canonical]')?.href ?? address;
  const result = await share(url, document.querySelector('h1').textContent);
  if (result !== 'shared') say(result, status.dataset[result], word => shareLink.textContent = word ?? shareWord);
});
