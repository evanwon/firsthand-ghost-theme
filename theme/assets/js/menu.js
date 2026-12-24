// The menu opens and closes by itself (it is a popover). This closes it after a link in it is followed,
// because it would otherwise stay on top of Ghost's sign-in window, or of a section on the same page.
const menu = document.getElementById('menu');

menu.addEventListener('click', event => {
  if (event.target.closest('a')) menu.hidePopover?.();
});
