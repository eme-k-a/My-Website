// One viewport of the review packet (WP-34, R8): boot the museum at `?test=1&mode=museum`, walk
// every requested stop with the test hook, screenshot it, record `stats()` and run axe, then open
// each exhibit's story, wait for the settled frame (F-028), screenshot it and run axe with the
// dialog open. Mirrors tests/e2e/capture.spec.ts and helpers.ts (goToStop, the dialog settle and
// expectNoAxeViolations' tags) and folds in scripts/experiments/perf-probe.mjs (load time and
// bytes over the wire). A failure at one stop is recorded on that stop and the walk goes on, so
// one broken stop never hides the rest of the packet.
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium, type Browser, type Page } from '@playwright/test';
import type { MuseumStats } from '../../src/app/testHooks';
import { TEST_IDS } from '../../src/app/testIds';
import type { StopId } from '../../src/content/ids';
import { isExhibit, SWIFTSHADER_ARGS, type ViewportSpec } from './config';
import type { AxeViolation, ViewportRecord } from './summary';

/** The tags of ARCHITECTURE §13.7, as in tests/e2e/helpers.ts expectNoAxeViolations. */
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

export const STEP_TIMEOUT_MS = 60_000;
export const BOOT_TIMEOUT_MS = 180_000;

export interface WalkOptions {
  origin: string;
  dir: string;
  viewport: ViewportSpec;
  stops: readonly StopId[];
  log: (line: string) => void;
}

/** `?test=1&mode=museum`, plus `&tier=` when the viewport sets one (as helpers.museumUrl). */
export function museumUrl(origin: string, tier: string | undefined): string {
  const search = new URLSearchParams({ test: '1', mode: 'museum' });
  if (tier) search.set('tier', tier);
  return `${origin}/?${search.toString()}`;
}

export const stopPng = (stop: string, viewport: string): string => `${stop}-${viewport}.png`;
export const dialogPng = (stop: string, viewport: string): string =>
  `${stop}-dialog-${viewport}.png`;

async function axe(page: Page): Promise<AxeViolation[]> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  return results.violations.map((v) => ({
    id: v.id,
    impact: v.impact ?? null,
    help: v.help,
    targets: v.nodes.map((n) => n.target.join(' ')),
  }));
}

async function goToStop(page: Page, id: StopId): Promise<void> {
  await page.evaluate(async (stop) => {
    const hook = window.__MUSEUM__;
    if (!hook) throw new Error('window.__MUSEUM__ is missing: does the URL have ?test=1?');
    await hook.goTo(stop, { instant: true });
  }, id);
  await page.waitForFunction(
    (stop) => window.__MUSEUM__?.settled === true && window.__MUSEUM__.stop === stop,
    id,
    { timeout: STEP_TIMEOUT_MS },
  );
}

/**
 * Waits until the canvas stops drawing: `stats().frames` unchanged over two samples 250 ms apart.
 * `settled` is true once the camera arrives, but light and beam fades can still be easing, and a
 * shot taken then differs between runs. Under ?test=1 nothing idles, so the demand frameloop
 * goes quiet once every transition ends; after `limitMs` the shot is taken anyway and the
 * caller records that the frame never went still.
 */
export async function waitForStillFrame(page: Page, limitMs = 10_000): Promise<boolean> {
  const frames = () => page.evaluate(() => window.__MUSEUM__?.stats().frames ?? -1);
  let last = await frames();
  let still = 0;
  const deadline = Date.now() + limitMs;
  while (Date.now() < deadline) {
    await page.waitForTimeout(250);
    const now = await frames();
    still = now === last ? still + 1 : 0;
    if (still >= 2) return true;
    last = now;
  }
  return false;
}

/** Opens the story and waits for the slide-in, a still camera and a still frame. */
async function captureDialog(page: Page, id: StopId): Promise<boolean> {
  const dialog = page.getByTestId(TEST_IDS.dialog);
  await page.getByTestId(TEST_IDS.open(id as Parameters<typeof TEST_IDS.open>[0])).click();
  await dialog.waitFor({ state: 'visible', timeout: STEP_TIMEOUT_MS });
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  // The camera's dolly and framing shift are damped and outlast `settled`: wait until the
  // exhibit's screen position holds still between two samples 250 ms apart (F-028).
  let last = '';
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const at = await page.evaluate(
      (exhibit) => window.__MUSEUM__?.screenPos(exhibit as never) ?? null,
      id,
    );
    const key = at ? `${at.x.toFixed(1)},${at.y.toFixed(1)}` : 'none';
    if (key === last) break;
    last = key;
    await page.waitForTimeout(250);
  }
  return waitForStillFrame(page);
}

async function closeDialog(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await page.getByTestId(TEST_IDS.dialog).waitFor({ state: 'hidden', timeout: STEP_TIMEOUT_MS });
}

const message = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).split('\n')[0]!;

export async function walkViewport(options: WalkOptions): Promise<ViewportRecord> {
  const { origin, dir, viewport: vp, stops, log } = options;
  const started = Date.now();
  const url = museumUrl(origin, vp.tier);
  const browser: Browser = await chromium.launch({ args: SWIFTSHADER_ARGS });
  const record: ViewportRecord = {
    tier: vp.tier ?? 'medium',
    size: { width: vp.width, height: vp.height, deviceScaleFactor: vp.deviceScaleFactor },
    url: url.slice(origin.length),
    load: { readyMs: 0, firstLoadKB: 0, walkKB: 0 },
    stops: {},
    dialogs: {},
    axe: {},
    errors: [],
    durationS: 0,
  };
  try {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.deviceScaleFactor,
      isMobile: vp.isMobile,
      hasTouch: vp.hasTouch,
      ...(vp.userAgent ? { userAgent: vp.userAgent } : {}),
    });
    const page = await context.newPage();
    let bytes = 0;
    page.on('requestfinished', (request) => {
      request
        .sizes()
        .then((s) => (bytes += s.responseBodySize + s.responseHeadersSize))
        .catch(() => {});
    });
    page.on('console', (m) => {
      if (m.type() === 'error') record.errors.push(`console: ${m.text()}`);
    });
    page.on('pageerror', (e) => record.errors.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (r) =>
      record.errors.push(`requestfailed: ${r.url().replace(origin, '')} ${r.failure()?.errorText}`),
    );

    const t0 = Date.now();
    await page.goto(url);
    await page.waitForFunction(() => window.__MUSEUM__?.ready === true, null, {
      timeout: BOOT_TIMEOUT_MS,
    });
    record.load.readyMs = Date.now() - t0;
    record.load.firstLoadKB = Math.round(bytes / 1024);

    for (const stop of stops) {
      const png = stopPng(stop, vp.name);
      try {
        const current = await page.evaluate(() => window.__MUSEUM__?.stop);
        if (current !== stop) await goToStop(page, stop);
        if (!(await waitForStillFrame(page))) record.errors.push(`${stop}: the frame never went still`);
        await page.screenshot({ path: join(dir, png), animations: 'disabled', caret: 'hide' });
        const stats = await page.evaluate(() => window.__MUSEUM__!.stats() as MuseumStats);
        record.stops[stop] = { png, stats };
        record.axe[stop] = await axe(page);
      } catch (error) {
        record.stops[stop] = { png, stats: null, error: message(error) };
        log(`${vp.name} ${stop}: ${message(error)}`);
        continue;
      }
      if (!isExhibit(stop)) continue;
      const shot = dialogPng(stop, vp.name);
      try {
        if (!(await captureDialog(page, stop))) {
          record.errors.push(`dialog-${stop}: the frame never went still`);
        }
        await page.screenshot({ path: join(dir, shot), animations: 'disabled', caret: 'hide' });
        record.dialogs[stop] = { png: shot };
        record.axe[`dialog-${stop}`] = await axe(page);
        await closeDialog(page);
      } catch (error) {
        record.dialogs[stop] = { png: shot, error: message(error) };
        log(`${vp.name} dialog ${stop}: ${message(error)}`);
        // Leave the page in a known state for the next stop.
        await page.keyboard.press('Escape').catch(() => {});
      }
    }
    record.load.walkKB = Math.round(bytes / 1024);
    await context.close();
  } catch (error) {
    record.errors.push(`walk: ${message(error)}`);
    log(`${vp.name}: ${message(error)}`);
  } finally {
    await browser.close();
  }
  record.durationS = Math.round((Date.now() - started) / 1000);
  return record;
}
