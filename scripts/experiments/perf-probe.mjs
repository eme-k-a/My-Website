/* global window */ // page.evaluate callbacks run in the browser
// v1.3 experiments: records __MUSEUM__.stats() at every stop and the bytes transferred, for one
// viewport and quality tier, against a running server (npx tsx scripts/serve-dist.ts --port N).
// SwiftShader draws without a GPU, so frame times are not meaningful; counts and bytes are.
// Usage: node scripts/experiments/perf-probe.mjs <baseUrl> <label> <width> <height> <tier> <mobile 0|1>
// Compare two JSON outputs with scripts/experiments/perf-compare.mjs.
import { chromium } from '@playwright/test';
const [base, label, w, h, tier, mobile] = process.argv.slice(2);
// Every stop in rail order (src/content/ids.ts plus the rail's stop-only ids).
const ids = [
  'lobby',
  'verafin',
  'mysa',
  'wailo',
  'cfia',
  'projects-door',
  'klarup',
  'finance-tracker',
  'volunteer-door',
  'nsbe-mun',
  'sdsj',
  'mun',
  'certifications',
  'desk',
];
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({
  viewport: { width: +w, height: +h },
  isMobile: mobile === '1',
  hasTouch: mobile === '1',
  deviceScaleFactor: 1,
});
const page = await ctx.newPage();
let bytes = 0;
const byType = {};
page.on('requestfinished', async (req) => {
  try {
    const s = await req.sizes();
    const n = s.responseBodySize + s.responseHeadersSize;
    bytes += n;
    const t = req.resourceType();
    byType[t] = (byType[t] || 0) + n;
  } catch {
    // A request that ended before its sizes could be read is left out of the totals.
  }
});
const t0 = Date.now();
await page.goto(`${base}/?test=1&mode=museum&tier=${tier}`);
await page.waitForFunction(() => window.__MUSEUM__?.ready === true, null, { timeout: 120000 });
const readyMs = Date.now() - t0;
await page.waitForTimeout(1500);
const firstBytes = bytes;
const rows = [];
for (const id of ids) {
  await page.evaluate((id) => window.__MUSEUM__.goTo(id, { instant: true }), id);
  await page
    .waitForFunction((id) => window.__MUSEUM__.stop === id && window.__MUSEUM__.settled, id, {
      timeout: 60000,
    })
    .catch(() => {});
  await page.waitForTimeout(800);
  const s = await page.evaluate(() => window.__MUSEUM__.stats());
  const ex = Object.entries(s.exhibits || {})
    .map(([k, v]) => `${k}:${v.triangles}`)
    .join(' ');
  rows.push({
    id,
    calls: s.calls,
    tris: s.triangles,
    texMB: +s.textureMB.toFixed(1),
    geos: s.geometries,
    mounted: s.mounted.length,
    ex,
  });
}
await page.waitForTimeout(1000);
console.log(
  JSON.stringify(
    {
      label,
      tier,
      readyMs,
      firstLoadKB: Math.round(firstBytes / 1024),
      fullWalkKB: Math.round(bytes / 1024),
      byTypeKB: Object.fromEntries(
        Object.entries(byType).map(([k, v]) => [k, Math.round(v / 1024)]),
      ),
      rows,
    },
    null,
    1,
  ),
);
await browser.close();
