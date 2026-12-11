// The review packet's summary.json (WP-34): its shape, the writer and the completeness check.
// Shape (WP-34 Todo): { date, commit, viewports: { <name>: { stops: { <id>: { png, stats } },
// dialogs: { <id>: { png } }, axe: { <state>: violations } } }, lighthouse: {...} }, plus a few
// fields the reviewer needs (tier, viewport size, load numbers, console errors, timings).
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { MuseumStats } from '../../src/app/testHooks';

/** One axe violation, reduced to what a finding cites. */
export interface AxeViolation {
  id: string;
  impact: string | null;
  help: string;
  targets: string[];
}

export interface StopRecord {
  /** File name inside the run folder. */
  png: string;
  stats: MuseumStats | null;
  /** Set when the stop could not be reached or captured; png and stats may then be missing. */
  error?: string;
}

export interface DialogRecord {
  png: string;
  error?: string;
}

export interface ViewportRecord {
  tier: string;
  size: { width: number; height: number; deviceScaleFactor: number };
  url: string;
  /** Navigation to `ready`, and bytes over the wire for the first load and the whole walk. */
  load: { readyMs: number; firstLoadKB: number; walkKB: number };
  stops: Record<string, StopRecord>;
  dialogs: Record<string, DialogRecord>;
  /** State key: the stop id, or `dialog-<id>` with that story open. */
  axe: Record<string, AxeViolation[]>;
  /** Console errors, page errors and failed requests seen during the walk. */
  errors: string[];
  durationS: number;
}

export interface LighthouseScores {
  performance: number | null;
  accessibility: number | null;
  'best-practices': number | null;
  seo: number | null;
}

export interface LighthouseEntry {
  /** Path and query of the audited URL (the port changes between runs). */
  url: string;
  /** The representative (median) run's category scores, 0 to 1. */
  scores: LighthouseScores;
  lcpMs: number | null;
  cls: number | null;
  tbtMs: number | null;
}

export interface LighthouseRecord {
  runs: number;
  /** Where the full reports are (gitignored .lighthouseci/), relative to the repo. */
  reports: string;
  formFactors: Record<string, LighthouseEntry[]>;
  /** Per form factor: 'pass', or the failing lines of `lhci assert` (recorded, never fatal). */
  assertions: Record<string, 'pass' | string[]>;
  error?: string;
}

export interface Summary {
  date: string;
  commit: string;
  /** True when the working tree had uncommitted changes. */
  dirty: boolean;
  version: string;
  /** The ids the run asked for, in order (the full lists unless --stops was given). */
  stops: string[];
  dialogs: string[];
  viewports: Record<string, ViewportRecord>;
  lighthouse: LighthouseRecord | null;
  durationS: number;
}

export async function writeSummary(dir: string, summary: Summary): Promise<string> {
  const file = join(dir, 'summary.json');
  await writeFile(file, `${JSON.stringify(summary, null, 2)}\n`);
  return file;
}

export interface Expected {
  viewports: number;
  stops: number;
  dialogs: number;
  /** Form factors Lighthouse must have scored; empty when the run skipped Lighthouse. */
  formFactors: readonly string[];
}

/**
 * Problems that keep the packet from being complete (an empty list means complete): every
 * viewport has every stop with a png and stats, every dialog with a png, an axe entry for each of
 * those states, and Lighthouse has category scores for every form factor.
 */
export function checkSummary(summary: Summary, expected: Expected): string[] {
  const problems: string[] = [];
  const viewports = Object.entries(summary.viewports ?? {});
  if (viewports.length !== expected.viewports) {
    problems.push(`expected ${expected.viewports} viewports, found ${viewports.length}`);
  }
  for (const [name, v] of viewports) {
    const stops = Object.entries(v.stops ?? {});
    const dialogs = Object.entries(v.dialogs ?? {});
    if (stops.length !== expected.stops) {
      problems.push(`${name}: expected ${expected.stops} stops, found ${stops.length}`);
    }
    if (dialogs.length !== expected.dialogs) {
      problems.push(`${name}: expected ${expected.dialogs} dialogs, found ${dialogs.length}`);
    }
    for (const [id, stop] of stops) {
      if (stop.error) problems.push(`${name} ${id}: ${stop.error}`);
      if (!stop.png) problems.push(`${name} ${id}: no png`);
      if (!stop.stats) problems.push(`${name} ${id}: no stats`);
      if (!Array.isArray(v.axe?.[id])) problems.push(`${name} ${id}: no axe result`);
    }
    for (const [id, dialog] of dialogs) {
      if (dialog.error) problems.push(`${name} dialog ${id}: ${dialog.error}`);
      if (!dialog.png) problems.push(`${name} dialog ${id}: no png`);
      if (!Array.isArray(v.axe?.[`dialog-${id}`])) {
        problems.push(`${name} dialog ${id}: no axe result`);
      }
    }
  }
  if (expected.formFactors.length > 0) {
    const lh = summary.lighthouse;
    if (!lh) problems.push('no Lighthouse results');
    else {
      if (lh.error) problems.push(`Lighthouse: ${lh.error}`);
      for (const factor of expected.formFactors) {
        const entries = lh.formFactors?.[factor] ?? [];
        if (entries.length === 0) problems.push(`Lighthouse ${factor}: no URLs scored`);
        for (const entry of entries) {
          const missing = Object.entries(entry.scores ?? {})
            .filter(([, score]) => typeof score !== 'number')
            .map(([category]) => category);
          if (Object.keys(entry.scores ?? {}).length === 0) missing.push('every category');
          if (missing.length > 0) {
            problems.push(`Lighthouse ${factor} ${entry.url}: no ${missing.join(', ')} score`);
          }
        }
      }
    }
  }
  return problems;
}
