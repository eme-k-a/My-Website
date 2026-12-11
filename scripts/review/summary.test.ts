// WP-34: the summary writer's shape and the completeness check (A2's rules).
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { MuseumStats } from '../../src/app/testHooks';
import { EXHIBIT_IDS, STOP_ONLY_IDS } from '../../src/content/ids';
import { FULL_PACKET } from './check';
import { allStops, EXPECTED, VIEWPORTS } from './config';
import { checkSummary, writeSummary, type Summary, type ViewportRecord } from './summary';

const stats = { calls: 90, triangles: 20000, mounted: ['verafin'] } as unknown as MuseumStats;

function viewport(name: string, stops = allStops()): ViewportRecord {
  const exhibits = stops.filter((s) => (EXHIBIT_IDS as readonly string[]).includes(s));
  return {
    tier: 'medium',
    size: { width: 1, height: 1, deviceScaleFactor: 1 },
    url: '/?test=1&mode=museum',
    load: { readyMs: 1, firstLoadKB: 1, walkKB: 1 },
    stops: Object.fromEntries(stops.map((s) => [s, { png: `${s}-${name}.png`, stats }])),
    dialogs: Object.fromEntries(exhibits.map((s) => [s, { png: `${s}-dialog-${name}.png` }])),
    axe: Object.fromEntries([
      ...stops.map((s) => [s, []]),
      ...exhibits.map((s) => [`dialog-${s}`, []]),
    ]),
    errors: [],
    durationS: 1,
  };
}

const scores = { performance: 0.6, accessibility: 1, 'best-practices': 1, seo: 1 };
const entry = (url: string) => ({ url, scores: { ...scores }, lcpMs: 1, cls: 0, tbtMs: 1 });

function fullSummary(): Summary {
  return {
    date: '2026-12-11',
    commit: 'a'.repeat(40),
    dirty: false,
    version: '1.3.0',
    stops: allStops(),
    dialogs: [...EXHIBIT_IDS],
    viewports: Object.fromEntries(VIEWPORTS.map((v) => [v.name, viewport(v.name)])),
    lighthouse: {
      runs: 3,
      reports: '.lighthouseci/review/2026-12-11',
      formFactors: {
        mobile: [entry('/?test=1&mode=museum'), entry('/resume/')],
        desktop: [entry('/?test=1&mode=museum'), entry('/resume/')],
      },
      assertions: { mobile: 'pass', desktop: 'pass' },
    },
    durationS: 600,
  };
}

describe('expected counts', () => {
  it('come from src/content/ids.ts (M7 restart: 14 stops and 10 dialogs today)', () => {
    expect(EXPECTED.stops).toBe(EXHIBIT_IDS.length + STOP_ONLY_IDS.length);
    expect(EXPECTED.dialogs).toBe(EXHIBIT_IDS.length);
    expect(allStops()).toHaveLength(EXPECTED.stops);
    expect(new Set(allStops()).size).toBe(EXPECTED.stops);
  });

  it('cover the four viewports of the brief with their tiers', () => {
    expect(VIEWPORTS.map((v) => [v.name, v.tier ?? 'medium', v.width, v.height])).toEqual([
      ['desktop', 'high', 1440, 900],
      ['laptop', 'medium', 1280, 720],
      ['pixel7', 'medium', 412, 839],
      ['pixel7-landscape', 'medium', 863, 360],
    ]);
    expect(FULL_PACKET).toEqual({
      viewports: 4,
      stops: EXPECTED.stops,
      dialogs: EXPECTED.dialogs,
      formFactors: ['mobile', 'desktop'],
    });
  });
});

describe('writeSummary', () => {
  let dir = '';
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it('writes summary.json with the brief shape, readable by the A2 node -e check', async () => {
    dir = await mkdtemp(join(tmpdir(), 'review-'));
    const file = await writeSummary(dir, fullSummary());
    expect(file).toBe(join(dir, 'summary.json'));
    const text = await readFile(file, 'utf8');
    expect(text.endsWith('}\n')).toBe(true);
    const parsed = JSON.parse(text) as Summary;
    expect(Object.keys(parsed)).toEqual(
      expect.arrayContaining(['date', 'commit', 'viewports', 'lighthouse']),
    );
    // The brief's check: 4 viewports, then stops and dialogs per viewport.
    const v = Object.values(parsed.viewports);
    expect(v).toHaveLength(4);
    for (const x of v) {
      expect(Object.keys(x.stops)).toHaveLength(EXPECTED.stops);
      expect(Object.keys(x.dialogs)).toHaveLength(EXPECTED.dialogs);
      for (const stop of Object.values(x.stops)) expect(stop).toMatchObject({ png: expect.any(String), stats: expect.any(Object) });
      for (const dialog of Object.values(x.dialogs)) expect(dialog).toEqual({ png: expect.any(String) });
      expect(Object.keys(x.axe)).toHaveLength(EXPECTED.stops + EXPECTED.dialogs);
    }
    expect(parsed.lighthouse?.formFactors.mobile?.[0]?.scores).toEqual(scores);
    expect(checkSummary(parsed, FULL_PACKET)).toEqual([]);
  });
});

describe('checkSummary', () => {
  it('passes a complete packet', () => {
    expect(checkSummary(fullSummary(), FULL_PACKET)).toEqual([]);
  });

  it('reports a missing viewport, stop, dialog, stats and axe state', () => {
    const s = fullSummary();
    delete s.viewports['pixel7-landscape'];
    const desktop = s.viewports.desktop!;
    delete desktop.stops.desk;
    delete desktop.dialogs.mun;
    desktop.stops.lobby!.stats = null;
    delete desktop.axe.verafin;
    delete desktop.axe['dialog-cfia'];
    expect(checkSummary(s, FULL_PACKET)).toEqual([
      'expected 4 viewports, found 3',
      `desktop: expected ${EXPECTED.stops} stops, found ${EXPECTED.stops - 1}`,
      `desktop: expected ${EXPECTED.dialogs} dialogs, found ${EXPECTED.dialogs - 1}`,
      'desktop lobby: no stats',
      'desktop verafin: no axe result',
      'desktop dialog cfia: no axe result',
    ]);
  });

  it('reports a stop that failed to capture', () => {
    const s = fullSummary();
    s.viewports.laptop!.stops.wailo = { png: 'wailo-laptop.png', stats: null, error: 'timeout' };
    expect(checkSummary(s, FULL_PACKET)).toEqual(['laptop wailo: timeout', 'laptop wailo: no stats']);
  });

  it('requires Lighthouse scores for every form factor unless the run skipped it', () => {
    const s = fullSummary();
    s.lighthouse!.formFactors.desktop = [];
    s.lighthouse!.formFactors.mobile![1]!.scores.seo = null;
    expect(checkSummary(s, FULL_PACKET)).toEqual([
      'Lighthouse mobile /resume/: no seo score',
      'Lighthouse desktop: no URLs scored',
    ]);
    s.lighthouse = null;
    expect(checkSummary(s, FULL_PACKET)).toEqual(['no Lighthouse results']);
    expect(checkSummary(s, { ...FULL_PACKET, formFactors: [] })).toEqual([]);
  });
});
