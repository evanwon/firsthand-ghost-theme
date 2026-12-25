// A Copy button on every block of code.
import {copy, say} from 'share';

const {codeCopy, codeCopied, codeFailed} = document.querySelector('main > article > [role=status]').dataset;

for (const code of document.querySelectorAll('.gh-content pre > code')) {
  // Before an owner's highlighter changes it, and without Markdown's last line break.
  const text = code.textContent.replace(/\n$/, '');
  if (!text.trim()) continue;

  const pre = code.parentElement;
  const block = document.createElement('div');
  block.className = 'code';
  pre.replaceWith(block);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = codeCopy;
  block.append(pre, button);
  // See cards.js.
  pre.tabIndex = 0;

  button.addEventListener('click', async () => {
    const result = await copy(text);
    if (result === 'failed') getSelection().selectAllChildren(block.firstChild);
    say(result, result === 'copied' ? codeCopied : codeFailed, word => button.textContent = word ?? codeCopy);
  });
}
