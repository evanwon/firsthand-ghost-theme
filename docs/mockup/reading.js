// Sections you can link to. Ghost already gives every heading an id, so existing links keep working.
// Each heading becomes a link to itself: a phone offers its share sheet, everything else copies the link.
const content = document.querySelector('.gh-content');
const headings = [...content.querySelectorAll(':scope > :is(h1, h2, h3, h4, h5, h6)[id]')];
const touch = matchMedia('(pointer: coarse)');
const status = document.createElement('p');
status.className = 'vh';
status.setAttribute('role', 'status');
document.body.append(status);

const arrive = heading => {
  document.querySelector('.is-target')?.classList.remove('is-target');
  heading.classList.add('is-target');
};

for (const heading of headings) {
  const title = heading.textContent;
  const link = document.createElement('a');
  link.className = 'section-link';
  link.href = `#${heading.id}`;
  link.append(...heading.childNodes);
  heading.append(link);
  link.addEventListener('click', async event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const url = new URL(link.href);
    arrive(heading);
    if (touch.matches && navigator.share) {
      navigator.share({title, url: url.href}).catch(() => {});
      return;
    }
    let said = 'Link copied';
    try { await navigator.clipboard.writeText(url.href); } catch { said = 'Copy blocked here'; }
    heading.dataset.said = said;
    status.textContent = said;
    setTimeout(() => { delete heading.dataset.said; status.textContent = ''; }, 2000);
  });
}

// A long article gets a list of its sections: in the margin on a wide screen, folded under the title on a phone.
const top = headings.filter(h => h.localName === 'h2');
if (top.length > 2) {
  const contents = document.createElement('details');
  contents.className = 'contents';
  const summary = document.createElement('summary');
  summary.textContent = 'In this article';
  const list = document.createElement('ul');
  for (const heading of top) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = `#${heading.id}`;
    link.textContent = heading.textContent;
    link.addEventListener('click', event => {
      event.preventDefault();
      arrive(heading);
      heading.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    });
    item.append(link);
    list.append(item);
  }
  contents.append(summary, list);
  // In the margin under the date on a wide screen; at the top of the text on a phone.
  const wide = matchMedia('(min-width: 800px)');
  const place = () => { contents.open = wide.matches; wide.matches ? document.querySelector('.who').append(contents) : content.prepend(contents); };
  wide.addEventListener('change', place);
  place();
}
