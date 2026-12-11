// Completeness check of a review packet (WP-34 A2): `npx tsx scripts/review/check.ts [run folder]`
// (default: the newest folder in review/runs with a summary.json). The expected counts come from
// src/content/ids.ts (RULINGS "M7 restart"): every viewport of config.ts, EXHIBIT_IDS plus
// STOP_ONLY_IDS stops and EXHIBIT_IDS dialogs each, stats and axe per state, and Lighthouse
// category scores for mobile and desktop. Prints `summary ok` or the problems, and exits 1 on any.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EXPECTED, VIEWPORTS } from './config';
import { FORM_FACTORS } from './lighthouse';
import { checkSummary, type Expected, type Summary } from './summary';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const FULL_PACKET: Expected = {
  viewports: VIEWPORTS.length,
  stops: EXPECTED.stops,
  dialogs: EXPECTED.dialogs,
  formFactors: Object.keys(FORM_FACTORS),
};

export function latestRun(runsDir: string): string | undefined {
  if (!existsSync(runsDir)) return undefined;
  return readdirSync(runsDir)
    .filter((name) => existsSync(join(runsDir, name, 'summary.json')))
    .sort()
    .at(-1);
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(resolve(entry)).href) {
  const runs = join(ROOT, 'review', 'runs');
  const arg = process.argv[2];
  const dir = arg ? resolve(arg) : join(runs, latestRun(runs) ?? '');
  const file = join(dir, 'summary.json');
  if (!existsSync(file)) {
    console.error(`no summary.json in ${dir}`);
    process.exit(1);
  }
  const problems = checkSummary(JSON.parse(readFileSync(file, 'utf8')) as Summary, FULL_PACKET);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exit(1);
  console.log(
    `summary ok (${FULL_PACKET.viewports} viewports, ${FULL_PACKET.stops} stops and ${FULL_PACKET.dialogs} dialogs each, Lighthouse ${FULL_PACKET.formFactors.join(' and ')})`,
  );
}
