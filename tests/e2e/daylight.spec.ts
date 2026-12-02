import { expect, test } from './fixtures';

test('visitors can find a project, play the check-in and move to the next room', async ({
  page,
}) => {
  await page.goto('/museum/');
  await page.getByRole('button', { name: 'Projects', exact: true }).click();
  const objects = page.getByRole('list', { name: 'Exhibits' }).getByRole('listitem');
  await expect(objects).toHaveCount(2);
  await objects
    .first()
    .getByRole('link', { name: /^Inspect / })
    .last()
    .click();
  await expect(page).toHaveURL(/\/museum\/exhibit\/klarup\//);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Play the check-in' }).click();
  await expect(page.getByRole('status')).toContainText('return for your next session');
  await page.getByRole('link', { name: /Next object/ }).click();
  await expect(page).toHaveURL(/\/museum\/exhibit\/finance-tracker\//);
  await page.getByText('View object photographs').click();
  await expect(page.locator('#photographs')).toHaveAttribute('open', '');
});

test('the report module changes the chart in the daylight room', async ({ page }) => {
  await page.goto('/museum/exhibit/verafin/');
  await page.getByRole('button', { name: 'Release module 03' }).click();
  await expect(page.getByRole('status')).toContainText('Module 03 is out');
  await page.getByRole('button', { name: 'Reinsert module 03' }).click();
  await expect(page.getByRole('status')).toContainText('Module 03 is seated');
});
