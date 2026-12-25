// A Copy button on every block of code, from Ghost's code card or a Markdown card. article.css has kept room for it.
import {copy} from 'share';

const status = document.querySelector('main > article > [role=status]');

for (const code of document.querySelectorAll('.gh-content pre > code')) {
  // As the author wrote it: an owner's highlighter may change it later. Markdown ends it with a line break.
  const text = code.textContent.replace(/\n$/, '');
  const pre = code.parentElement;
  // Safari lets the keyboard scroll only what can have focus.
  if (pre.scrollWidth > pre.clientWidth) pre.tabIndex = 0;

  const block = document.createElement('div');
  block.className = 'code';
  pre.replaceWith(block);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = status.dataset.codeCopy;
  block.append(pre, button);

  let back;
  button.addEventListener('click', async () => {
    const result = await copy(text);
    // Then the browser's own Copy has it.
    if (result === 'failed') getSelection().selectAllChildren(block.firstChild);
    button.textContent = status.textContent = result === 'copied' ? status.dataset.codeCopied : status.dataset.codeFailed;
    clearTimeout(back);
    back = setTimeout(() => {
      button.textContent = status.dataset.codeCopy;
      status.textContent = '';
    }, result === 'copied' ? 2000 : 6000);
  });
}
