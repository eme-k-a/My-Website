// Lighthouse for the review packet (WP-34): the repo's own lhci configs (lighthouserc.cjs for
// mobile, lighthouserc.desktop.cjs for desktop), pointed at the runner's server instead of the
// fixed port 4180, then `lhci collect`, `lhci assert` and a filesystem upload. The packet keeps
// the representative run's category scores per URL; the full reports stay in the gitignored
// .lighthouseci/review/<run>/. An assertion failure is recorded, never fatal: the review files
// it as a finding.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import type { LighthouseEntry, LighthouseRecord, LighthouseScores } from './summary';

const require = createRequire(import.meta.url);

export const FORM_FACTORS = {
  mobile: 'lighthouserc.cjs',
  desktop: 'lighthouserc.desktop.cjs',
} as const;
export type FormFactor = keyof typeof FORM_FACTORS;

interface LhciConfig {
  ci: {
    collect: {
      url: string[];
      startServerCommand?: string;
      startServerReadyPattern?: string;
      numberOfRuns: number;
      settings: Record<string, unknown>;
      [key: string]: unknown;
    };
    assert: { assertMatrix: { matchingUrlPattern: string; assertions: unknown }[] };
    upload: Record<string, unknown>;
  };
}

/** The repo config with every `http://localhost:<port>` replaced by `origin`. */
export function retarget(config: LhciConfig, origin: string, runs: number): LhciConfig {
  const from = new URL(config.ci.collect.url[0]!).origin;
  const swap = (s: string) => s.split(from).join(origin);
  const collect = { ...config.ci.collect };
  delete collect.startServerCommand;
  delete collect.startServerReadyPattern;
  return {
    ci: {
      ...config.ci,
      collect: {
        ...collect,
        url: collect.url.map(swap),
        numberOfRuns: runs,
        // As in ci.yml: the full-page screenshot timed out under SwiftShader (CI run 152).
        settings: { ...collect.settings, disableFullPageScreenshot: true },
      },
      assert: {
        assertMatrix: config.ci.assert.assertMatrix.map((m) => ({
          ...m,
          matchingUrlPattern: swap(m.matchingUrlPattern),
        })),
      },
    },
  };
}

function run(args: string[], log: string[]): Promise<number> {
  return new Promise((done, fail) => {
    const child = spawn('npx', ['lhci', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d: Buffer) => log.push(d.toString()));
    child.stderr.on('data', (d: Buffer) => log.push(d.toString()));
    child.on('error', fail);
    child.on('close', (code) => done(code ?? 1));
  });
}

interface ManifestEntry {
  url: string;
  isRepresentativeRun: boolean;
  jsonPath: string;
  summary: Record<string, number | null>;
}

interface Lhr {
  audits: Record<string, { numericValue?: number }>;
}

const num = (lhr: Lhr, audit: string): number | null => {
  const value = lhr.audits[audit]?.numericValue;
  return typeof value === 'number' ? Math.round(value * 1000) / 1000 : null;
};

const score = (summary: Record<string, number | null>, key: string): number | null =>
  typeof summary[key] === 'number' ? summary[key] : null;

/** Representative runs of a filesystem upload's manifest.json, as packet entries. */
export async function readManifest(file: string): Promise<LighthouseEntry[]> {
  const manifest = JSON.parse(await readFile(file, 'utf8')) as ManifestEntry[];
  const entries: LighthouseEntry[] = [];
  for (const entry of manifest.filter((e) => e.isRepresentativeRun)) {
    const lhr = JSON.parse(await readFile(entry.jsonPath, 'utf8')) as Lhr;
    const url = new URL(entry.url);
    const scores: LighthouseScores = {
      performance: score(entry.summary, 'performance'),
      accessibility: score(entry.summary, 'accessibility'),
      'best-practices': score(entry.summary, 'best-practices'),
      seo: score(entry.summary, 'seo'),
    };
    entries.push({
      url: `${url.pathname}${url.search}`,
      scores,
      lcpMs: num(lhr, 'largest-contentful-paint'),
      cls: num(lhr, 'cumulative-layout-shift'),
      tbtMs: num(lhr, 'total-blocking-time'),
    });
  }
  return entries.sort((a, b) => a.url.localeCompare(b.url));
}

export interface LighthouseOptions {
  root: string;
  origin: string;
  runName: string;
  runs: number;
  factors: readonly FormFactor[];
  log: (line: string) => void;
}

export async function lighthouse(options: LighthouseOptions): Promise<LighthouseRecord> {
  const { root, origin, runName, runs, factors, log } = options;
  const base = join(root, '.lighthouseci', 'review', runName);
  await rm(base, { recursive: true, force: true });
  await mkdir(base, { recursive: true });
  const result: LighthouseRecord = {
    runs,
    reports: relative(root, base),
    formFactors: {},
    assertions: {},
  };
  const errors: string[] = [];
  for (const factor of factors) {
    const started = Date.now();
    const config = require(join(root, FORM_FACTORS[factor])) as LhciConfig;
    const rc = join(base, `${factor}.lighthouserc.json`);
    await writeFile(rc, JSON.stringify(retarget(config, origin, runs), null, 2));
    const out: string[] = [];
    const collected = await run(['collect', `--config=${rc}`], out);
    if (collected !== 0) {
      errors.push(`${factor}: lhci collect exited ${collected}`);
      log(out.join('').split('\n').slice(-20).join('\n'));
      continue;
    }
    const assertOut: string[] = [];
    const asserted = await run(['assert', `--config=${rc}`], assertOut);
    result.assertions[factor] =
      asserted === 0
        ? 'pass'
        : assertOut
            .join('')
            .split('\n')
            .filter((l) => /failure|warning|expected|found/i.test(l))
            .map((l) => l.trim())
            .slice(0, 40);
    const dir = join(base, factor);
    const uploaded = await run(
      ['upload', `--config=${rc}`, '--target=filesystem', `--outputDir=${dir}`],
      out,
    );
    const manifest = join(dir, 'manifest.json');
    if (uploaded !== 0 || !existsSync(manifest)) {
      errors.push(`${factor}: lhci upload exited ${uploaded}`);
      continue;
    }
    result.formFactors[factor] = await readManifest(manifest);
    log(`lighthouse ${factor}: ${((Date.now() - started) / 1000).toFixed(0)} s`);
  }
  if (errors.length > 0) result.error = errors.join('; ');
  return result;
}
