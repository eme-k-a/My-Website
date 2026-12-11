import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { museumUrl, waitForMuseum } from './helpers';

/** Sheet scroll, in CSS px, that counts as "the swipe scrolled". */
const SCROLLED = 10;

/** Resolves on the page's next animation frame, after the event loop has caught up. */
const nextFrame = (page: Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));

/** Two animation frames: a style change made before this has been through a rendered frame. */
async function settleFrames(page: Page) {
  await nextFrame(page);
  await nextFrame(page);
}

test('dragging a medal keeps the sheet still and swiping beside it scrolls', async ({ page }) => {
  test.skip(test.info().project.name !== 'pixel7');
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(museumUrl('/exhibit/certifications/'));
  await waitForMuseum(page);
  await page.getByRole('button', { name: 'Object', exact: true }).click();
  const stage = page.locator('canvas[aria-label$="rotation and zoom"]');
  const sheet = page.locator('dialog[open] [role=region]').filter({ has: stage });
  const offsets = () => sheet.evaluate((el) => [el.scrollTop, window.scrollY]);
  const pixels = () => stage.evaluate((el: HTMLCanvasElement) => el.toDataURL());
  await expect
    .poll(() =>
      stage.evaluate(
        (el: HTMLCanvasElement) => el.getContext('2d')!.getImageData(0, 0, 1, 1).data[3],
      ),
    )
    .toBe(255);
  // F-064: the canvas stays `hidden` until the inspector is ready, and centering a hidden canvas
  // does nothing. On a slow runner the old order (center first, then wait for the drawing) left
  // the sheet at the top, so the final swipe, which scrolls the sheet back up, had nothing to
  // scroll: 0 px. Center it once it has drawn, and let the scroll land in a rendered frame.
  await expect(stage).toBeVisible();
  await stage.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await settleFrames(page);
  const initial = await offsets();
  expect(initial[0], 'centering the canvas scrolled the sheet').toBeGreaterThan(SCROLLED);
  const front = await pixels();
  const box = (await stage.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const input = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', x = 0, y = 0) =>
    input.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }],
    });

  await touch('touchStart', x, y);
  await expect(sheet).toHaveCSS('overflow-y', 'hidden');
  for (let i = 1; i <= 6; i++) {
    await touch('touchMove', x + 3 * i, y - ((box.height / 2 + 10) * i) / 6);
    expect(await offsets()).toEqual(initial);
  }
  await touch('touchEnd');
  await expect.poll(pixels).not.toBe(front);
  expect(await offsets()).toEqual(initial);
  await touch('touchStart', x, y);
  await touch('touchCancel');
  await expect(sheet).toHaveCSS('overflow-y', 'auto');
  await expect(stage).not.toHaveAttribute('data-touch-rotating', '');

  // Start on the instructions and cross into the canvas. The start target owns the gesture.
  // F-064, beyond the centering above: computed style reads `auto` as soon as the main thread
  // restyles, so let the scroller's return to `auto` reach a rendered frame before the swipe,
  // check that the start point really is on the instructions (not the canvas), and send one
  // move per animation frame, so a loaded runner sees every move.
  await settleFrames(page);
  const instructions = page.getByText('Drag to rotate, or use the arrow keys.', { exact: false });
  const text = (await instructions.boundingBox())!;
  const outsideY = text.y + text.height / 2;
  const startsOnText = await instructions.evaluate(
    (el, [px, py]) => el.contains(document.elementFromPoint(px!, py!)),
    [x, outsideY],
  );
  expect(startsOnText, 'the swipe starts on the instructions').toBe(true);
  const before = await offsets();
  expect(before, 'the swipe starts from the same offsets').toEqual(initial);
  await touch('touchStart', x, outsideY);
  for (let i = 1; i <= 8; i++) {
    await nextFrame(page);
    await touch('touchMove', x, outsideY + i * 16);
  }
  await nextFrame(page);
  await touch('touchEnd');
  await expect
    .poll(async () => Math.abs((await offsets())[0]! - before[0]!), { timeout: 30_000 })
    .toBeGreaterThan(SCROLLED);
  expect((await offsets())[1]).toBe(initial[1]);
});
