import {connect} from './site/ghost.mjs';

export const siteUrl = process.env.SITE_URL || 'http://localhost:2368';

/** The Admin API, signed in as the site's owner. */
export const owner = () => connect(siteUrl, {email: process.env.SITE_EMAIL, password: process.env.SITE_PASSWORD});

/**
 * Shows this page the site as if these settings were saved, the way Ghost Admin previews a change. Nothing
 * is saved, so tests that run at the same time don't notice. Ghost allows the theme's own settings
 * (`custom`) and `logo`, `icon`, `cover`, `c` (accent color), `d` (description), `hf` and `bf` (fonts).
 * With `custom`, the theme settings it leaves out are empty, not what the site has.
 */
export async function preview(page, {custom, ...settings}) {
  const header = new URLSearchParams({...settings, ...(custom && {custom: JSON.stringify(custom)})}).toString();
  await page.route(`${siteUrl}/**`, (route, request) => (
    request.isNavigationRequest() ? route.continue({headers: {...request.headers(), 'x-ghost-preview': header}}) : route.fallback()
  ));
}

/** Signs this page's browser in as one of the demo writer's members. */
export async function signIn(page, email) {
  const admin = await owner();
  const {members: [member]} = await admin.request('GET', `members/?filter=${encodeURIComponent(`email:'${email}'`)}`);
  await page.goto(await admin.signInUrl(member.id));
}

/** On which side of its first letter the final period of a right-to-left text is, and where the text starts. */
export const ends = locator => locator.evaluate(element => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const text = walker.nextNode();
  const place = at => {
    const range = document.createRange();
    range.setStart(text, at);
    range.setEnd(text, at + 1);
    return range.getBoundingClientRect();
  };
  const all = document.createRange();
  all.selectNodeContents(element);
  const first = text.data.search(/\S/);
  return {period: place(text.data.trimEnd().length - 1).left < place(first).left ? 'left' : 'right', at: Math.round(all.getBoundingClientRect().left)};
});
