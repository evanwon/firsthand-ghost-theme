// What a careful look at a page finds, for page.evaluate(): each returns a list of what is wrong, in words.
// They run in the page, so each has to be complete in itself.

/** Words and images that stick out of the window, or that a box around them cuts off. */
export function cutOff() {
  const wide = document.documentElement.clientWidth;
  const found = new Set();
  const describe = element => `${element.localName}.${[...element.classList].join('.')} “${(element.textContent || element.alt || '').trim().replace(/\s+/g, ' ').slice(0, 40)}”`;
  if (document.documentElement.scrollWidth > wide) found.add(`the page scrolls sideways: ${document.documentElement.scrollWidth}px in ${wide}px`);

  const check = (element, rect, around) => {
    if (!rect.width || !rect.height) return;
    let {left, right, top, bottom} = rect;
    for (let box = around; box && box !== document.body; box = box.parentElement) {
      const style = getComputedStyle(box);
      // For screen readers only, not shown now, or cut on purpose: the first lines of a post, and names in a bookmark.
      if (style.clipPath !== 'none' || style.visibility === 'hidden' || style.opacity === '0' || style.webkitLineClamp !== 'none' || style.textOverflow === 'ellipsis') return;
      const edges = box.getBoundingClientRect();
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') ({left, right} = edges);
      else if (style.overflowX !== 'visible' && (left < edges.left - 1 || right > edges.right + 1)) found.add(`cut off by ${describe(box)}: ${describe(element)}`);
      if (['hidden', 'clip'].includes(style.overflowY) && (top < edges.top - 1 || bottom > edges.bottom + 1)) found.add(`cut off by ${describe(box)}: ${describe(element)}`);
    }
    if (left < -1 || right > wide + 1) found.add(`out of the window: ${describe(element)}`);
  };
  const range = document.createRange();
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const text = texts.currentNode;
    if (!text.data.trim() || !text.parentElement.checkVisibility()) continue;
    range.selectNodeContents(text);
    // The letters themselves, without the room that a font leaves above and below them.
    const spare = Math.max(0, range.getClientRects()[0]?.height - parseFloat(getComputedStyle(text.parentElement).fontSize) || 0) / 2;
    const {left, right, top, bottom, width, height} = range.getBoundingClientRect();
    check(text.parentElement, {left, right, width, height, top: top + spare, bottom: bottom - spare}, text.parentElement);
  }
  for (const image of document.querySelectorAll('img, video, iframe, input, button')) {
    if (image.checkVisibility()) check(image, image.getBoundingClientRect(), image.parentElement);
  }
  return [...found];
}

/** Pairs of words or images that lie over each other. */
export function crowded() {
  const things = [];
  const seen = element => element.checkVisibility({opacityProperty: true, visibilityProperty: true}) && !element.closest('.vh');
  // Only the part that a box around it lets through.
  const add = (element, words, {left, right, top, bottom}) => {
    for (let box = element; box && box !== document.body; box = box.parentElement) {
      const {overflowX, overflowY} = getComputedStyle(box);
      const edges = box.getBoundingClientRect();
      if (overflowX !== 'visible') [left, right] = [Math.max(left, edges.left), Math.min(right, edges.right)];
      if (overflowY !== 'visible') [top, bottom] = [Math.max(top, edges.top), Math.min(bottom, edges.bottom)];
    }
    if (right > left && bottom > top) things.push({element, words, left, right, top, bottom});
  };
  const range = document.createRange();
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const text = texts.currentNode;
    const element = text.parentElement;
    if (!text.data.trim() || !seen(element)) continue;
    range.selectNodeContents(text);
    // The letters themselves, without the room that a font leaves above and below them.
    const size = parseFloat(getComputedStyle(element).fontSize);
    for (const {left, right, top, bottom} of range.getClientRects()) {
      const middle = (top + bottom) / 2;
      add(element, text.data.trim(), {left, right, top: middle - size * .3, bottom: middle + size * .3});
    }
  }
  for (const element of document.querySelectorAll('img, video, iframe, input:not(.scheme input)')) {
    // A picture behind the words of a card.
    if (!seen(element) || element.closest('.kg-signup-card > picture, .kg-header-card > picture')) continue;
    add(element, element.alt || element.placeholder || element.localName, element.getBoundingClientRect());
  }
  things.sort((a, b) => a.top - b.top);
  const found = new Set();
  for (const [index, a] of things.entries()) {
    for (const b of things.slice(index + 1)) {
      if (b.top > a.bottom - 1) break;
      if (a.element === b.element || a.left > b.right - 1 || b.left > a.right - 1) continue;
      // Ghost's play button and controls are over the film.
      if ([a, b].some(({element}) => element.closest('.kg-video-container'))) continue;
      found.add(`“${a.words.slice(0, 40)}” and “${b.words.slice(0, 40)}”`);
    }
  }
  return [...found];
}

/** What a finger has less than 44px of height for, except links inside sentences. */
export function small() {
  const found = new Set();
  for (const target of document.querySelectorAll('a[href], button, input, summary, label')) {
    // The players' controls are as Ghost draws them.
    if (!target.checkVisibility({opacityProperty: true, visibilityProperty: true}) || target.closest('.vh, [inert], .kg-audio-card, .kg-video-card')) continue;
    // The label is what is tapped.
    if (target.matches('.scheme input')) continue;
    const block = target.closest('p, li, h1, h2, h3, h4, h5, h6, figcaption, blockquote, td, .kg-callout-text');
    if (target.localName === 'a' && getComputedStyle(target).display === 'inline' && block && block.textContent.trim() !== target.textContent.trim()) continue;
    // Some take taps from around them, with a clear ::after.
    let {height} = target.getBoundingClientRect();
    if (height < 43.5) {
      target.scrollIntoView({block: 'center', behavior: 'instant'});
      const {left, right, top, bottom} = target.getBoundingClientRect();
      const x = (left + right) / 2;
      const y = (top + bottom) / 2;
      const ours = y => target.contains(document.elementFromPoint(x, y)) || document.elementFromPoint(x, y)?.contains(target);
      if (ours(y - 21.5) && ours(y + 21.5)) continue;
      found.add(`${Math.round(height)}px: ${target.localName}.${[...target.classList].join('.')} “${(target.textContent || target.ariaLabel || '').trim().replace(/\s+/g, ' ').slice(0, 40)}”`);
    }
  }
  scrollTo(0, 0);
  return [...found];
}
