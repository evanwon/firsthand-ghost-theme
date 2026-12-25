// A Copy button on every block of code. article.css has kept room for it.
import {copy, say} from 'share';

const {codeCopy, codeCopied, codeFailed} = document.querySelector('main > article > [role=status]').dataset;

for (const code of document.querySelectorAll('.gh-content pre > code')) {
  // Now, before an owner's highlighter changes it. Markdown adds a line break at the end.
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
  // Safari's keyboard scrolls only what can have focus.
  pre.tabIndex = 0;

  button.addEventListener('click', async () => {
    const result = await copy(text);
    // Selected, the browser's own Copy has it.
    if (result === 'failed') getSelection().selectAllChildren(block.firstChild);
    say(result, result === 'copied' ? codeCopied : codeFailed, word => button.textContent = word ?? codeCopy);
  });
}
