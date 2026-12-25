// Opens an article's images full screen, in viewer.hbs. menu.js closes it for Ghost's search.
const dialog = document.querySelector('.viewer');
const strip = dialog.querySelector('.strip');
const caption = dialog.querySelector('figcaption');
const status = dialog.querySelector('[role=status]');
const [previous, next, close] = dialog.querySelectorAll('button');
let images;
let shown;

/** The largest version's address and width. A drawing is sharp at any size. */
const largest = ({srcset, src, naturalWidth, width}) => (
  [...srcset.matchAll(/(\S+) (\d+)w/g)].at(-1)?.slice(1) ?? [src, /\.svg\b/.test(src) ? 9999 : naturalWidth || width]
);

/** Also after a resize: Safari loses the place when a phone is turned. */
function goTo(index) {
  strip.children[index]?.scrollIntoView();
  // For Safari's keyboard.
  caption.tabIndex = caption.scrollHeight > caption.clientHeight ? 0 : -1;
}
addEventListener('resize', () => goTo(shown));

function open(index) {
  strip.replaceChildren(...images.map(image => {
    const place = document.createElement('div');
    const picture = new Image();
    // What is here already, in the largest size.
    picture.src = image.currentSrc || image.src;
    picture.alt = image.alt;
    picture.style = `--width: ${largest(image)[1]}; --shape: ${image.naturalWidth / image.naturalHeight || image.width / image.height}`;
    place.append(picture);
    return place;
  }));
  caption.innerHTML = images[index].closest('figure').querySelector('figcaption')?.innerHTML ?? '';
  previous.hidden = next.hidden = !images[1];
  dialog.showModal();
  dialog.focus();
  shown = -1;
  goTo(index);
  show();
}

function show() {
  const index = Math.round(Math.abs(strip.scrollLeft) / strip.scrollWidth * images.length);
  if (index === shown) return;
  shown = index;
  previous.ariaDisabled = !index;
  next.ariaDisabled = !images[index + 1];
  status.textContent = (images[1] ? `${dialog.dataset.place.replace('%', index + 1).replace('#', images.length)}. ` : '') + images[index].alt;
  const picture = strip.children[index].firstChild;
  const large = new Image();
  [large.src] = largest(images[index]);
  // The same address again would start a GIF over.
  if (picture.src !== large.src) large.decode().then(() => picture.src = large.src, () => {});
}
strip.addEventListener('scroll', show);

// Chrome skips an image after a long, fast swipe, so one finger finds only the nearest two.
for (const type of ['touchstart', 'click', 'keydown', 'wheel']) {
  dialog.addEventListener(type, ({touches}) => {
    for (const [index, {style}] of [...strip.children].entries()) {
      style.scrollSnapAlign = touches?.length === 1 && Math.abs(index - shown) > 1 ? 'none' : '';
    }
  }, {capture: true, passive: true});
}

dialog.addEventListener('click', ({target, detail}) => {
  if (target === previous) goTo(shown - 1);
  else if (target === next) goTo(shown + 1);
  else if (target === close || target.closest('a') || !target.closest('img, figcaption, .controls')) {
    dialog.close();
    // Safari draws a focus ring after a tap, too.
    const button = document.activeElement;
    if (!detail) return;
    button.blur();
    button.focus({preventScroll: true, focusVisible: false});
  }
});
dialog.addEventListener('keydown', event => {
  const way = {ArrowLeft: -1, ArrowRight: 1}[event.key];
  // With Alt or Cmd: Back and Forward.
  if (!way || event.altKey || event.metaKey) return;
  event.preventDefault();
  strip.scrollBy(way * strip.clientWidth, 0);
});

const zoomed = () => visualViewport.scale > 1.01;
// A finger then moves around in the image.
visualViewport.addEventListener('resize', () => strip.style.overflowX = zoomed() ? 'hidden' : '');
dialog.addEventListener('close', () => {
  if (!zoomed()) return;
  // The article would stay as large. Another initial scale resets it.
  const viewport = document.querySelector('meta[name=viewport]');
  const {content} = viewport;
  viewport.content = content.replace('scale=1', 'scale=1.01');
  setTimeout(() => viewport.content = content, 50);
});

for (const card of document.querySelectorAll('.gh-content > :is(.kg-image-card, .kg-gallery-card)')) {
  const all = [...card.querySelectorAll('img')].filter(image => !image.closest('a'));
  for (const [index, image] of all.entries()) {
    const button = document.createElement('button');
    button.className = 'zoom';
    button.ariaLabel = dialog.dataset.open;
    button.ariaDescription = image.alt;
    (image.closest('picture') ?? image).after(button);
    // Last, as an owner's own lightbox may take the click.
    const click = event => setTimeout(() => {
      if (event.defaultPrevented) return;
      images = all;
      // Closing goes back there.
      button.focus({preventScroll: true, focusVisible: !event.detail});
      open(index);
    });
    image.addEventListener('click', click);
    button.addEventListener('click', click);
  }
}
