// Opens the images of an article full screen, in the dialog of viewer.hbs.
const dialog = document.querySelector('.viewer');
const strip = dialog.querySelector('.strip');
const caption = dialog.querySelector('figcaption');
const status = dialog.querySelector('[role=status]');
const [previous, next, close] = dialog.querySelectorAll('button');
let images;
let shown;

/** The address and width of the largest version, which Ghost lists last. It lists none for a small image. */
const largest = image => [...image.srcset.matchAll(/(\S+) (\d+)w/g)].at(-1)?.slice(1) ?? [image.src, image.naturalWidth || image.width];
const goTo = index => strip.children[index]?.scrollIntoView();

function open(image) {
  strip.replaceChildren(...images.map(image => {
    const place = document.createElement('div');
    const picture = new Image();
    // The version that is here already, in the size of the largest.
    picture.src = image.currentSrc || image.src;
    picture.alt = image.alt;
    picture.style = `--width: ${largest(image)[1]}; --shape: ${image.naturalWidth / image.naturalHeight || image.width / image.height}`;
    place.append(picture);
    return place;
  }));
  caption.innerHTML = image.closest('figure').querySelector('figcaption')?.innerHTML ?? '';
  previous.hidden = next.hidden = !images[1];
  // The scrollbar's room stays, so nothing moves.
  const {documentElement: root} = document;
  root.style.scrollbarGutter = innerWidth > root.clientWidth ? 'stable' : '';
  dialog.showModal();
  dialog.focus();
  // Safari's keyboard scrolls only what can have focus.
  caption.tabIndex = caption.scrollHeight > caption.clientHeight ? 0 : -1;
  shown = -1;
  goTo(images.indexOf(image));
  show();
}

/** Catches up with the image in view. */
function show() {
  const index = Math.round(Math.abs(strip.scrollLeft) / strip.scrollWidth * images.length);
  if (index === shown) return;
  shown = index;
  previous.ariaDisabled = !index;
  next.ariaDisabled = !images[index + 1];
  status.textContent = images[1] ? `${dialog.dataset.place.replace('%', index + 1).replace('#', images.length)}. ${images[index].alt}` : '';
  const picture = strip.children[index].firstChild;
  const large = new Image();
  [large.src] = largest(images[index]);
  // The same address again would start a GIF over.
  if (picture.src !== large.src) large.decode().then(() => picture.src = large.src, () => {});
}
strip.addEventListener('scroll', show);
// Safari loses the place when a phone is turned.
addEventListener('resize', () => goTo(shown));

dialog.addEventListener('click', ({target, detail}) => {
  if (target === previous) goTo(shown - 1);
  else if (target === next) goTo(shown + 1);
  else if (target === close || target.closest('a') || !target.closest('img, figcaption, .controls')) {
    dialog.close();
    // Safari draws the focus ring of the image's button after a tap, too.
    const button = document.activeElement;
    if (!detail) return;
    button.blur();
    button.focus({preventScroll: true, focusVisible: false});
  }
});
dialog.addEventListener('keydown', event => {
  const {key, altKey, ctrlKey, metaKey} = event;
  // Ghost's search would open underneath.
  if (key === 'k' && (ctrlKey || metaKey)) dialog.close();
  const way = {ArrowLeft: -1, ArrowRight: 1}[key];
  // With Alt or Cmd, the browser's Back and Forward.
  if (!way || altKey || metaKey) return;
  event.preventDefault();
  strip.scrollBy(way * strip.clientWidth, 0);
});

const zoomed = () => visualViewport.scale > 1.01;
// A finger then moves around in the image, not to the next one.
visualViewport.addEventListener('resize', () => strip.style.overflowX = zoomed() ? 'hidden' : '');
dialog.addEventListener('close', () => {
  if (!zoomed()) return;
  // The article would stay as large. Another initial size, and back, resets it.
  const viewport = document.querySelector('meta[name=viewport]');
  const {content} = viewport;
  viewport.content = content.replace('scale=1', 'scale=1.01');
  setTimeout(() => viewport.content = content, 50);
});

for (const card of document.querySelectorAll('.gh-content > :is(.kg-image-card, .kg-gallery-card)')) {
  const all = [...card.querySelectorAll('img')].filter(image => !image.closest('a'));
  for (const image of all) {
    const box = document.createElement('div');
    box.className = 'zoom';
    const button = document.createElement('button');
    button.ariaLabel = dialog.dataset.open;
    button.ariaDescription = image.alt;
    const picture = image.closest('picture') ?? image;
    picture.replaceWith(box);
    box.append(picture, button);
    box.addEventListener('click', ({detail}) => {
      images = all;
      // Where the browser goes back to.
      button.focus({preventScroll: true, focusVisible: !detail});
      open(image);
    });
  }
}
