// Share opens Ghost's own window. Ghost leaves that out when memberships, tips and recommendations are all off, and
// a blocked script can keep it away. Then this shares the link with what the browser has.

/** @returns {Promise<'copied' | 'failed'>} */
export async function copy(url) {
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** @returns {Promise<'shared' | 'copied' | 'failed'>} */
export async function share(url, title) {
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

const link = document.querySelector('.share');
const status = document.querySelector('main > article > [role=status]');
let back;

link?.addEventListener('click', async event => {
  if (document.getElementById('ghost-portal-root')) return;
  event.preventDefault();
  // The post's own address, without what brought this reader here.
  const url = document.querySelector('link[rel=canonical]')?.href ?? location.origin + location.pathname;
  const result = await share(url, document.querySelector('h1').textContent);
  if (result === 'shared') return;
  link.dataset.word ??= link.textContent;
  link.textContent = status.textContent = status.dataset[result];
  clearTimeout(back);
  back = setTimeout(() => {
    link.textContent = link.dataset.word;
    status.textContent = '';
  }, result === 'copied' ? 2000 : 6000);
});
