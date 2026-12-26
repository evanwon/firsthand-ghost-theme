// A site at an address that isn't the root, such as example.com/blog/. That its requests all succeed is in layout.spec.mjs.
import {expect} from '@playwright/test';
import {sites, test} from './helpers.mjs';
import {PAGES} from './pages.mjs';

const url = sites.subfolder?.url;

test('every address on every page is under the site’s own', {tag: '@subfolder'}, async ({page}) => {
  for (const {name, path} of PAGES.filter(({site}) => site === 'subfolder')) {
    await page.goto(url + path);
    const outside = await page.evaluate(url => [...document.querySelectorAll('[href], [src], form[action]')]
      .map(element => element.href || element.src || element.action)
      .filter(address => address.startsWith(location.origin) && address !== url && !address.startsWith(`${url}/`)), url);
    expect(outside, name).toEqual([]);
    expect(await page.locator('main a').count(), name).toBeGreaterThan(1);
  }
});

test('the menu, a post, its neighbors and search lead to pages that are there', {tag: '@subfolder'}, async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  const goes = async (link, to) => {
    await link.click();
    await expect(page).toHaveURL(`${url}${to}`);
    await expect(page.locator('h1')).not.toHaveText('This page doesn’t exist');
  };
  await page.goto(`${url}/`);
  await goes(page.locator('.row h2 a').first(), '/keep-a-notebook/');
  await goes(page.locator('.nearby a').first(), '/letters-i-didnt-send/');
  await page.getByRole('button', {name: 'Menu'}).click();
  await goes(page.locator('#site_menu').getByRole('link', {name: 'About'}), '/about/');
  await page.getByRole('button', {name: 'Search this site'}).click();
  const search = page.frameLocator('iframe[title^="Search"]');
  await search.getByRole('combobox').fill('ferry');
  await goes(search.getByText('What the ferry timetable').first(), '/ferry-timetable/');
  await goes(page.locator('.brand'), '/');
});
