import {connect} from './site/ghost.mjs';

export const siteUrl = process.env.SITE_URL || 'http://localhost:2368';

/** The Admin API, signed in as the site's owner. */
export const owner = () => connect(siteUrl, {email: process.env.SITE_EMAIL, password: process.env.SITE_PASSWORD});

/**
 * Shows this page the site as if these settings were saved, the way Ghost Admin previews a change. Nothing
 * is saved, so tests that run at the same time don't notice. Ghost allows the theme's own settings
 * (`custom`) and `logo`, `icon`, `cover`, `c` (accent color), `d` (description), `hf` and `bf` (fonts).
 */
export async function preview(page, {custom, ...settings}) {
  const header = new URLSearchParams({...settings, ...(custom && {custom: JSON.stringify(custom)})}).toString();
  await page.route(`${siteUrl}/**`, (route, request) => (
    request.isNavigationRequest() ? route.continue({headers: {...request.headers(), 'x-ghost-preview': header}}) : route.fallback()
  ));
}
