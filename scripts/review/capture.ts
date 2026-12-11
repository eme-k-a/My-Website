// `npm run review` (WP-34, R8; PLAN §6 item 1): one command, no manual steps, a complete and
// reproducible review packet in review/runs/<YYYY-MM-DD>/:
//
//   1. `npm run build` (skipped with --no-build; dist/ must then exist);
//   2. serve dist/ with the production headers on a free port (scripts/serve-dist.ts);
//   3. for each viewport (desktop 1440 x 900 at tier high, laptop 1280 x 720 at medium, Pixel 7,
//      Pixel 7 landscape), walk every stop and open every exhibit's story at ?test=1&mode=museum:
//      screenshots, stats() per stop and axe per state (scripts/review/browser.ts);
//   4. 320 px grayscale thumbnails of the desktop stops for D6 (ART_DIRECTION §7);
//   5. Lighthouse, mobile and desktop, with the repo's lhci configs (scripts/review/lighthouse.ts);
//   6. summary.json, and scorecard.md from review/TEMPLATE_SCORECARD.md;
//   7. print the run folder, and exit non-zero only when the packet is incomplete.
//
// Options (for reruns and quick checks; a review round uses none of them):
//   --no-build             reuse dist/
//   --no-lighthouse        skip step 5 (the packet is then incomplete by design)
//   --viewports=a,b        a subset of desktop, laptop, pixel7, pixel7-landscape
//   --stops=a,b            a subset of the stop ids (dialogs follow the exhibit stops)
//   --label=x              run folder review/runs/<date>-x
//   --lh-runs=n            Lighthouse runs per URL (default 3, as lighthouserc.cjs)
//   --workers=n            viewports walked at once (default 2)
//   --port=n               serve on this port (default: a free one)
//
// Screenshots are deterministic for a commit (?test=1: frozen clock, seeded noise, DPR 1). PNGs
// are gitignored (review/runs/**/*.png); summary.json and scorecard.md are meant to be committed.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { StopId } from '../../src/content/ids';
import { serveDist } from '../serve-dist';
import { walkViewport } from './browser';
import {
  allStops,
  EXPECTED,
  isExhibit,
  isoDate,
  KNOWN_STOPS,
  previousRun,
  runFolderName,
  VIEWPORTS,
  type ViewportSpec,
} from './config';
import { FORM_FACTORS, lighthouse, type FormFactor } from './lighthouse';
import { parseReferenceStills, renderScorecard } from './scorecard';
import { checkSummary, writeSummary, type Summary, type ViewportRecord } from './summary';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUNS = join(ROOT, 'review', 'runs');

export interface CaptureOptions {
  build: boolean;
  lighthouse: boolean;
  viewports: ViewportSpec[];
  stops: StopId[];
  label: string | undefined;
  lhRuns: number;
  workers: number;
  port: number;
}

function flag(argv: string[], name: string): string | undefined {
  return argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
}

function list(raw: string | undefined): string[] | undefined {
  return raw
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function positive(raw: string | undefined, fallback: number, name: string): number {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} must be a whole number`);
  return n;
}

export function parseArgs(argv: string[]): CaptureOptions {
  const known = [
    'no-build',
    'no-lighthouse',
    'viewports',
    'stops',
    'label',
    'lh-runs',
    'workers',
    'port',
  ];
  for (const arg of argv) {
    const name = arg.replace(/^--/, '').split('=')[0]!;
    if (!arg.startsWith('--') || !known.includes(name)) throw new Error(`unknown option ${arg}`);
  }
  const names = list(flag(argv, 'viewports'));
  const viewports = names
    ? names.map((n) => {
        const v = VIEWPORTS.find((x) => x.name === n);
        if (!v) throw new Error(`--viewports: unknown viewport '${n}'`);
        return v;
      })
    : [...VIEWPORTS];
  const stopNames = list(flag(argv, 'stops'));
  const unknown = stopNames?.filter((s) => !KNOWN_STOPS.has(s)) ?? [];
  if (unknown.length > 0) throw new Error(`--stops: unknown stop ids ${unknown.join(', ')}`);
  const order = allStops();
  const stops = stopNames ? order.filter((s) => stopNames.includes(s)) : order;
  const label = flag(argv, 'label');
  if (label !== undefined && !/^[a-z0-9][a-z0-9.-]*$/.test(label)) {
    throw new Error('--label may hold lower-case letters, digits, dots and hyphens');
  }
  return {
    build: !argv.includes('--no-build'),
    lighthouse: !argv.includes('--no-lighthouse'),
    viewports,
    stops,
    label,
    lhRuns: Math.max(1, positive(flag(argv, 'lh-runs'), 3, 'lh-runs')),
    workers: Math.max(1, positive(flag(argv, 'workers'), 2, 'workers')),
    port: positive(flag(argv, 'port'), 0, 'port'),
  };
}

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

/** Runs `tasks` with at most `limit` at once, keeping their order in the result. */
async function pool<T>(limit: number, tasks: (() => Promise<T>)[]): Promise<T[]> {
  const results: T[] = new Array<T>(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]!();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

async function thumbnails(dir: string, record: ViewportRecord): Promise<void> {
  const { default: sharp } = await import('sharp');
  for (const [id, stop] of Object.entries(record.stops)) {
    const source = join(dir, stop.png);
    if (!existsSync(source)) continue;
    await sharp(source).resize(320).grayscale().toFile(join(dir, `${id}-thumb.png`));
  }
}

export async function capture(options: CaptureOptions): Promise<{ dir: string; ok: boolean }> {
  const started = Date.now();
  const log = (line: string) =>
    console.log(`[review ${((Date.now() - started) / 1000).toFixed(0).padStart(4)} s] ${line}`);

  if (options.build) {
    log('npm run build');
    const built = spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
    if (built.status !== 0) throw new Error(`npm run build exited ${built.status}`);
  }
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) {
    throw new Error('dist/index.html is missing: run without --no-build');
  }

  const date = isoDate(new Date());
  const name = runFolderName(RUNS, date, options.label);
  const dir = join(RUNS, name);
  await mkdir(dir, { recursive: true });
  const runPath = relative(ROOT, dir);
  log(`run folder ${runPath}`);

  const server = await serveDist({ port: options.port, quiet: true });
  const origin = `http://localhost:${(server.address() as AddressInfo).port}`;
  log(`serving dist/ on ${origin}`);
  const dialogs = options.stops.filter(isExhibit);
  const viewports: Record<string, ViewportRecord> = {};
  let lh: Summary['lighthouse'] = null;
  try {
    const records = await pool(
      options.workers,
      options.viewports.map((viewport) => async () => {
        log(`${viewport.name}: walking ${options.stops.length} stops, ${dialogs.length} dialogs`);
        const record = await walkViewport({ origin, dir, viewport, stops: options.stops, log });
        log(`${viewport.name}: done in ${record.durationS} s`);
        return record;
      }),
    );
    options.viewports.forEach((v, i) => (viewports[v.name] = records[i]!));
    if (viewports.desktop) await thumbnails(dir, viewports.desktop);
    if (options.lighthouse) {
      lh = await lighthouse({
        root: ROOT,
        origin,
        runName: name,
        runs: options.lhRuns,
        factors: Object.keys(FORM_FACTORS) as FormFactor[],
        log,
      });
    }
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }

  const status = git('status', '--porcelain', '--untracked-files=no');
  const summary: Summary = {
    date,
    commit: git('rev-parse', 'HEAD'),
    dirty: status.length > 0,
    version: (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string })
      .version,
    stops: options.stops,
    dialogs,
    viewports,
    lighthouse: lh,
    durationS: Math.round((Date.now() - started) / 1000),
  };
  await writeSummary(dir, summary);

  const previous = previousRun(RUNS, name);
  const scorecard = renderScorecard({
    template: await readFile(join(ROOT, 'review', 'TEMPLATE_SCORECARD.md'), 'utf8'),
    summary,
    runPath,
    previousPath: previous ? `review/runs/${previous}` : undefined,
    previousDir: previous ? join(RUNS, previous) : undefined,
    references: parseReferenceStills(
      await readFile(join(ROOT, 'docs', 'ART_DIRECTION.md'), 'utf8'),
    ),
  });
  await writeFile(join(dir, 'scorecard.md'), scorecard);

  const full = options.stops.length === allStops().length;
  const problems = checkSummary(summary, {
    viewports: options.viewports.length,
    stops: full ? EXPECTED.stops : options.stops.length,
    dialogs: full ? EXPECTED.dialogs : dialogs.length,
    formFactors: options.lighthouse ? Object.keys(FORM_FACTORS) : [],
  });
  for (const problem of problems) log(`incomplete: ${problem}`);
  log(`${problems.length === 0 ? 'complete' : 'INCOMPLETE'} packet in ${summary.durationS} s`);
  console.log(runPath);
  return { dir: runPath, ok: problems.length === 0 };
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(resolve(entry)).href) {
  try {
    const { ok } = await capture(parseArgs(process.argv.slice(2)));
    process.exit(ok ? 0 : 1);
  } catch (error) {
    console.error(`review: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
