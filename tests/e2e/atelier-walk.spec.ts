import { expect, test } from './fixtures';

test('walk to the chapter plinth, inspect it and return with the tile seated', async ({ page }) => {
  test.skip(test.info().project.name !== 'pixel7', 'Exercise the touch controls on Pixel 7');
  await page.goto('/museum/');
  await page.getByRole('button', { name: 'Walk the gallery' }).tap();
  const hall = page.getByRole('dialog', { name: 'Daylight sculpture hall' });
  const selector = hall.getByLabel('Explore a plinth');
  await selector.selectOption({ label: 'The Chapter Address' });
  await hall.getByRole('button', { name: 'Insert address tile' }).tap();
  await expect(hall.getByRole('button', { name: 'Remove address tile' })).toBeEnabled();
  await hall.getByRole('link', { name: 'Inspect object' }).tap();
  await expect(page.getByRole('button', { name: 'Remove address tile' })).toBeVisible();
  await page.getByRole('link', { name: 'Return to plinth' }).tap();
  await expect(selector.locator('option:checked')).toHaveText('The Chapter Address');
  await expect(hall.getByRole('button', { name: 'Remove address tile' })).toBeEnabled();
  await hall.getByRole('button', { name: 'Exit walk' }).tap();
  await expect(hall).toHaveCount(0);
});
