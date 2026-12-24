import {expect, test} from '@playwright/test';

test('Ghost serves the theme', async ({page}) => {
  const response = await page.goto('/');
  expect(response.status()).toBe(200);
  await expect(page.locator('body')).toHaveAttribute('data-theme-name', 'firsthand');
  await expect(page.getByRole('link', {name: 'Keep a notebook you’re allowed to ruin'})).toBeVisible();
});
