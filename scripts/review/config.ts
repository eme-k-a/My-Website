// Review capture configuration (WP-34, R8): the four viewports, the stop and dialog lists and the
// run folder name. The lists come from src/content (ids.ts and the main track), never from fixed
// numbers, so a new exhibit joins the packet without an edit here (RULINGS "M7 restart").
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { devices } from '@playwright/test';
import {
  doorId,
  EXHIBIT_IDS,
  STOP_ONLY_IDS,
  type ExhibitId,
  type StopId,
} from '../../src/content/ids';
import { content } from '../../src/content/index';
import { mainTrack } from '../../src/content/selectors';
import type { QualityTier } from '../../src/museum/exhibits/_kit/types';

export interface ViewportSpec {
  name: string;
  /** `&tier=` in the URL; undefined keeps the ?test=1 default (medium). */
  tier: QualityTier | undefined;
  width: number;
  height: number;
  deviceScaleFactor: number;
  isMobile: boolean;
  hasTouch: boolean;
  userAgent?: string;
}

const pixel7 = devices['Pixel 7'];
const pixel7Landscape = devices['Pixel 7 landscape'];

/**
 * WP-34 Todo: desktop 1440 x 900 at tier high (what most desktop visitors get), laptop 1280 x 720
 * at medium, Pixel 7 and Pixel 7 landscape at the default medium. Phones keep Playwright's device
 * scale factor, as the `pixel7` project and earlier rounds do; ?test=1 still renders at DPR 1.
 */
export const VIEWPORTS: readonly ViewportSpec[] = [
  {
    name: 'desktop',
    tier: 'high',
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
  },
  {
    name: 'laptop',
    tier: 'medium',
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
  },
  {
    name: 'pixel7',
    tier: undefined,
    width: pixel7.viewport.width,
    height: pixel7.viewport.height,
    deviceScaleFactor: pixel7.deviceScaleFactor,
    isMobile: pixel7.isMobile,
    hasTouch: pixel7.hasTouch,
    userAgent: pixel7.userAgent,
  },
  {
    name: 'pixel7-landscape',
    tier: undefined,
    width: pixel7Landscape.viewport.width,
    height: pixel7Landscape.viewport.height,
    deviceScaleFactor: pixel7Landscape.deviceScaleFactor,
    isMobile: pixel7Landscape.isMobile,
    hasTouch: pixel7Landscape.hasTouch,
    userAgent: pixel7Landscape.userAgent,
  },
];

/** Headless WebGL flags (ARCHITECTURE §1.4), the same as playwright.config.ts. */
export const SWIFTSHADER_ARGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

/** Every main stop with each wing's items right after its door (the prerendered section order). */
export function allStops(): StopId[] {
  const stops: StopId[] = [];
  for (const stop of mainTrack(content)) {
    stops.push(stop);
    const wing = content.wings.find((w) => doorId(w.id) === stop);
    if (wing) stops.push(...(wing.items as ExhibitId[]));
  }
  return stops;
}

/** The counts a complete packet holds per viewport (RULINGS "M7 routing" and "M7 restart"). */
export const EXPECTED = {
  stops: EXHIBIT_IDS.length + STOP_ONLY_IDS.length,
  dialogs: EXHIBIT_IDS.length,
} as const;

export const isExhibit = (stop: string): stop is ExhibitId =>
  (EXHIBIT_IDS as readonly string[]).includes(stop);

export const KNOWN_STOPS: ReadonlySet<string> = new Set([...EXHIBIT_IDS, ...STOP_ONLY_IDS]);

/** `YYYY-MM-DD` in UTC. */
export const isoDate = (now: Date): string => now.toISOString().slice(0, 10);

/**
 * The run folder name: `<date>` or `<date>-<label>`; when that folder already holds a
 * summary.json (an earlier run the same day), `-2`, `-3` and so on, so a scored round is never
 * overwritten.
 */
export function runFolderName(runsDir: string, date: string, label?: string): string {
  const base = label ? `${date}-${label}` : date;
  const taken = (name: string) => existsSync(join(runsDir, name, 'summary.json'));
  if (!taken(base)) return base;
  for (let n = 2; ; n++) if (!taken(`${base}-${n}`)) return `${base}-${n}`;
}

/**
 * The previous scored round: the newest other run folder whose name starts with a date and that
 * holds a summary.json (this runner) or a scorecard.md (the rounds captured with capture.spec).
 * Names sort by date; undefined when there is none.
 */
export function previousRun(runsDir: string, current: string): string | undefined {
  if (!existsSync(runsDir)) return undefined;
  const has = (name: string, file: string) => existsSync(join(runsDir, name, file));
  return readdirSync(runsDir)
    .filter((name) => name !== current && /^\d{4}-\d{2}-\d{2}/.test(name))
    .filter((name) => has(name, 'summary.json') || has(name, 'scorecard.md'))
    .sort()
    .at(-1);
}
