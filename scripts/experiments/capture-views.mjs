/* global window */ // page.evaluate callbacks run in the browser
// v1.3: regenerates an exhibit's static studies images (public/exhibits/<id>/<id>-<view>.webp,
// 480 x 400, shown by StaticObjectViews) from the live inspector, so they match the current model.
// Views: the detail pose (the inspector's opening pose), overhead, front, right, back and left at
// elevation 0, and below. Run against a server (npx tsx scripts/serve-dist.ts --port N):
// Usage: node scripts/experiments/capture-views.mjs <baseUrl> <id> [outDir]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [base, id, outDir = `public/exhibits/${id}`] = process.argv.slice(2);
if (!base || !id) {
  console.error('usage: node scripts/experiments/capture-views.mjs <baseUrl> <id> [outDir]');
  process.exit(1);
}
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
});
await page.goto(`${base}/?test=1&mode=museum&tier=high`);
await page.waitForFunction(() => window.__MUSEUM__?.ready === true, null, { timeout: 120000 });
await page.evaluate((id) => window.__MUSEUM__.goTo(id, { instant: true }), id);
await page.waitForFunction((id) => window.__MUSEUM__.stop === id && window.__MUSEUM__.settled, id, {
  timeout: 60000,
});
await page.getByTestId(`card-${id}`).getByRole('button', { name: 'Inspect object' }).click();
const stage = page.getByRole('group', { name: /rotation and zoom$/ });
await stage.waitFor();

const pixels = () => stage.evaluate((el) => el.toDataURL('image/png'));
/** Waits until the canvas has drawn and holds still for two reads in a row. */
async function settle() {
  let last = '';
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(250);
    const opaque = await stage.evaluate(
      (el) => el.getContext('2d').getImageData(0, 0, 1, 1).data[3],
    );
    const now = await pixels();
    if (opaque === 255 && now === last) return;
    last = now;
  }
}
async function press(key, times = 1) {
  await stage.focus();
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
}
async function save(view) {
  await settle();
  const url = await stage.evaluate((el) => el.toDataURL('image/webp', 0.8));
  mkdirSync(outDir, { recursive: true });
  const file = `${outDir}/${id}-${view}.webp`;
  writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', file);
}

await press('Home');
await save('detail');
await page.getByRole('button', { name: 'Overhead view' }).click();
await save('top');
await press('ArrowDown', 6); // elevation 90 to 0, yaw 0
await save('front');
await press('ArrowRight', 6); // yaw 90
await save('right');
await press('ArrowRight', 6); // yaw 180
await save('back');
await press('ArrowRight', 6); // yaw 270
await save('left');
await press('ArrowRight', 6); // back to the front
await press('ArrowDown', 6); // elevation -90
await save('underside');
await browser.close();
