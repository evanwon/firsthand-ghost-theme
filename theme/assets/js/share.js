// Ghost leaves its own share window out when memberships, tips and recommendations are all off, and a blocked script can
// keep it away. Then Share uses what the browser has.
const link = document.querySelector('.share');
const name = link?.textContent;
const status = document.querySelector('main > article > [role=status]');

/** @returns {Promise<'copied' | 'failed'>} */
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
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

let silence;
/** Tells screen readers a word and calls `show` with it, then `show` without one after a moment, or before the next word. */
export function say(result, word, show) {
  silence?.();
  show(status.textContent = word);
  const timer = setTimeout(() => silence(), result === 'copied' ? 2000 : 6000);
  silence = () => {
    clearTimeout(timer);
    show();
    status.textContent = '';
  };
}

link?.addEventListener('click', async event => {
  if (document.getElementById('ghost-portal-root')) return;
  event.preventDefault();
  // Without ?ref=newsletter and the like.
  const url = document.querySelector('link[rel=canonical]')?.href ?? location.origin + location.pathname;
  const result = await share(url, document.querySelector('h1').textContent);
  if (result !== 'shared') say(result, status.dataset[result], word => link.textContent = word ?? name);
});
