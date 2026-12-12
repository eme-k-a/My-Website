// Fills review/TEMPLATE_SCORECARD.md into a run's scorecard.md (WP-34, R8 code for the R11
// format). The template has scalar placeholders `{{name}}` and two kinds of repeated blocks:
//
//   <!-- each viewport --> ... <!-- end viewport -->   once per captured viewport
//   <!-- each stop --> ... <!-- end stop -->           once per stop, inside a viewport block
//   <!-- each dialog --> ... <!-- end dialog -->       once per dialog, inside a viewport block
//
// Inside a viewport block the placeholders are the viewport's; inside a stop or dialog block,
// also that row's. An unknown placeholder is an error, so the template and this file cannot
// drift apart silently. The score cells stay empty: R11 fills them (review/rubric.md).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MuseumStats } from '../../src/app/testHooks';
import type { LighthouseRecord, Summary } from './summary';

export type Vars = Record<string, string>;

/** One approved still from docs/ART_DIRECTION.md section 10. */
export interface ReferenceStill {
  stop: string;
  dialog: boolean;
  viewport: string;
  path: string;
}

/** The rows of ART_DIRECTION §10 that carry a screenshot path. */
export function parseReferenceStills(markdown: string): ReferenceStill[] {
  const section = markdown.split(/^## 10\. /m)[1]?.split(/^## /m)[0] ?? '';
  const stills: ReferenceStill[] = [];
  for (const line of section.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    // | Gate | Date | Stop | Viewport and tier | Screenshot path | Approved by | Notes |
    const path = /`([^`]+\.png)`/.exec(cells[5] ?? '')?.[1];
    if (!path) continue;
    const stopCell = cells[3] ?? '';
    const viewportCell = (cells[4] ?? '').toLowerCase();
    stills.push({
      stop: stopCell.replace(/\s*\(dialog\)\s*$/, ''),
      dialog: /\(dialog\)/.test(stopCell),
      viewport: viewportCell.startsWith('pixel 7') ? 'pixel7' : viewportCell.split(/[ ,]/)[0]!,
      path,
    });
  }
  return stills;
}

function fill(text: string, vars: Vars, where: string): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = vars[name];
    if (value === undefined) throw new Error(`scorecard template: unknown {{${name}}} in ${where}`);
    return value;
  });
}

function blocks(text: string, kind: string, rows: Vars[], outer: Vars, where: string): string {
  const pattern = new RegExp(`<!-- each ${kind} -->\\n?([\\s\\S]*?)<!-- end ${kind} -->\\n?`, 'g');
  return text.replace(pattern, (_, body: string) =>
    rows.map((row) => fill(body, { ...outer, ...row }, `${where} ${kind}`)).join(''),
  );
}

export interface ViewportRows {
  vars: Vars;
  stops: Vars[];
  dialogs: Vars[];
}

/** Expands the blocks and placeholders of `template`, minus its leading comment (for editors). */
export function renderTemplate(template: string, scalars: Vars, viewports: ViewportRows[]): string {
  const expanded = template.replace(/^<!--[\s\S]*?-->\n/, '').replace(
    /<!-- each viewport -->\n?([\s\S]*?)<!-- end viewport -->\n?/g,
    (_, body: string) =>
      viewports
        .map((v) => {
          const vars = { ...scalars, ...v.vars };
          const withStops = blocks(body, 'stop', v.stops, vars, v.vars.viewport ?? '');
          const withDialogs = blocks(withStops, 'dialog', v.dialogs, vars, v.vars.viewport ?? '');
          return fill(withDialogs, vars, `viewport ${v.vars.viewport}`);
        })
        .join(''),
  );
  if (/<!-- (each|end) \w+ -->/.test(expanded)) {
    throw new Error('scorecard template: a block marker is unbalanced or outside its parent');
  }
  return fill(expanded, scalars, 'the template');
}

const pct = (score: number | null) => (score === null ? 'n/a' : String(Math.round(score * 100)));

export function lighthouseTable(lh: LighthouseRecord | null): string {
  if (!lh) return '_Lighthouse was skipped in this run (`--no-lighthouse`)._';
  const lines = [
    '| Form factor | URL | Performance | Accessibility | Best practices | SEO | LCP ms | CLS | TBT ms | Assertions |',
    '|---|---|---|---|---|---|---|---|---|---|',
  ];
  for (const [factor, entries] of Object.entries(lh.formFactors)) {
    const assertion = lh.assertions[factor];
    const verdict = assertion === 'pass' ? 'pass' : assertion ? 'fail (see below)' : 'n/a';
    for (const e of entries) {
      lines.push(
        `| ${factor} | \`${e.url}\` | ${pct(e.scores.performance)} | ${pct(e.scores.accessibility)} | ${pct(e.scores['best-practices'])} | ${pct(e.scores.seo)} | ${e.lcpMs ?? 'n/a'} | ${e.cls ?? 'n/a'} | ${e.tbtMs ?? 'n/a'} | ${verdict} |`,
      );
    }
  }
  for (const [factor, assertion] of Object.entries(lh.assertions)) {
    if (assertion === 'pass') continue;
    lines.push('', `${factor} \`lhci assert\` output:`, '', '```', ...assertion, '```');
  }
  if (lh.error) lines.push('', `Lighthouse error: ${lh.error}`);
  lines.push(
    '',
    `Median of ${lh.runs} run(s) per URL under SwiftShader; performance is noise there (ARCHITECTURE section 13.8). Full reports: \`${lh.reports}/\` (gitignored).`,
  );
  return lines.join('\n');
}

export function axeTable(summary: Summary): string {
  const lines = ['| Viewport | States | With violations | Violations |', '|---|---|---|---|'];
  const details: string[] = [];
  for (const [name, v] of Object.entries(summary.viewports)) {
    const states = Object.entries(v.axe);
    const failing = states.filter(([, list]) => list.length > 0);
    lines.push(
      `| ${name} | ${states.length} | ${failing.length} | ${failing.reduce((n, [, l]) => n + l.length, 0)} |`,
    );
    for (const [state, list] of failing) {
      for (const violation of list) {
        details.push(
          `- ${name} \`${state}\`: ${violation.id} (${violation.impact}): ${violation.targets.join(', ')}`,
        );
      }
    }
  }
  return [...lines, '', ...(details.length > 0 ? details : ['No axe violations.'])].join('\n');
}

export function errorList(summary: Summary): string {
  const lines: string[] = [];
  for (const [name, v] of Object.entries(summary.viewports)) {
    const failed = [
      ...Object.entries(v.stops)
        .filter(([, s]) => s.error)
        .map(([id, s]) => `stop ${id}: ${s.error}`),
      ...Object.entries(v.dialogs)
        .filter(([, d]) => d.error)
        .map(([id, d]) => `dialog ${id}: ${d.error}`),
      ...v.errors,
    ];
    for (const line of [...new Set(failed)]) lines.push(`- ${name}: ${line}`);
  }
  return lines.length > 0 ? lines.join('\n') : 'None.';
}

/** `stats()` of a previous round's stop: summary.json first, then the capture.spec JSON. */
export function previousStats(
  runDir: string,
  viewport: string,
  stop: string,
): MuseumStats | undefined {
  const summaryFile = join(runDir, 'summary.json');
  if (existsSync(summaryFile)) {
    const s = JSON.parse(readFileSync(summaryFile, 'utf8')) as Summary;
    return s.viewports[viewport]?.stops[stop]?.stats ?? undefined;
  }
  const file = join(runDir, `${stop}-${viewport}.json`);
  if (!existsSync(file)) return undefined;
  return (JSON.parse(readFileSync(file, 'utf8')) as { stats?: MuseumStats }).stats;
}

/** Whether a previous round captured `stop`'s dialog on `viewport`. */
function previousDialog(runDir: string, viewport: string, stop: string): boolean {
  const summaryFile = join(runDir, 'summary.json');
  if (existsSync(summaryFile)) {
    const s = JSON.parse(readFileSync(summaryFile, 'utf8')) as Summary;
    return Boolean(s.viewports[viewport]?.dialogs[stop]?.png);
  }
  // capture.spec with CAPTURE_DIALOGS=1 opened the story of every exhibit stop it captured; the
  // rounds that skipped dialogs say so in their scorecard, so a stop JSON is the best evidence.
  return existsSync(join(runDir, `${stop}-${viewport}.json`));
}

const arrow = (before: number | undefined, after: number, digits = 0) => {
  const a = after.toFixed(digits);
  if (before === undefined) return a;
  const b = before.toFixed(digits);
  return a === b ? a : `${b} to **${a}**`;
};

/** Draw calls, triangles and texture MB per stop against the previous round (perf-compare). */
export function statsTable(summary: Summary, previousDir: string | undefined): string {
  const lines: string[] = [];
  for (const [name, v] of Object.entries(summary.viewports)) {
    lines.push(
      `${name} (tier ${v.tier}; ready in ${(v.load.readyMs / 1000).toFixed(1)} s, first load ${v.load.firstLoadKB} KB, whole walk ${v.load.walkKB} KB):`,
      '',
      '| Stop | Draw calls | Triangles | Texture MB | Mounted |',
      '|---|---|---|---|---|',
    );
    for (const [id, stop] of Object.entries(v.stops)) {
      const s = stop.stats;
      if (!s) {
        lines.push(`| ${id} | n/a | n/a | n/a | n/a |`);
        continue;
      }
      const p = previousDir ? previousStats(previousDir, name, id) : undefined;
      lines.push(
        `| ${id} | ${arrow(p?.calls, s.calls)} | ${arrow(p?.triangles, s.triangles)} | ${arrow(p?.textureMB, s.textureMB, 1)} | ${s.mounted.length} |`,
      );
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

export interface ScorecardInput {
  template: string;
  summary: Summary;
  /** Repo-relative run folder, e.g. review/runs/2026-12-11. */
  runPath: string;
  /** Repo-relative previous round folder, or undefined. */
  previousPath: string | undefined;
  /** Absolute previous round folder (to read its stats), or undefined. */
  previousDir: string | undefined;
  references: ReferenceStill[];
}

export function renderScorecard(input: ScorecardInput): string {
  const { template, summary, runPath, previousPath, previousDir, references } = input;
  const reference = (stop: string, viewport: string, dialog: boolean) => {
    const still = references.find(
      (r) => r.stop === stop && r.viewport === viewport && r.dialog === dialog,
    );
    return still ? `\`${still.path}\`` : '';
  };
  // PNGs are gitignored, so a fresh checkout lacks them: the previous round's capture is known
  // from the PNG itself, its summary.json or the per-stop JSON that capture.spec wrote.
  const previousShot = (file: string, viewport: string, stop: string, dialog: boolean) => {
    if (!previousDir) return '';
    const known =
      existsSync(join(previousDir, file)) ||
      (dialog
        ? previousDialog(previousDir, viewport, stop)
        : previousStats(previousDir, viewport, stop) !== undefined);
    return known ? `\`${previousPath}/${file}\`` : '';
  };
  const scalars: Vars = {
    run: runPath.split('/').at(-1)!,
    runPath,
    date: summary.date,
    commit: summary.commit.slice(0, 7),
    dirty: summary.dirty ? ' (uncommitted changes in the working tree)' : '',
    version: summary.version,
    previous: previousPath ? `\`${previousPath}/scorecard.md\`` : 'none',
    viewportCount: String(Object.keys(summary.viewports).length),
    stopCount: String(summary.stops.length),
    dialogCount: String(summary.dialogs.length),
    durationMin: (summary.durationS / 60).toFixed(1),
    lighthouse: lighthouseTable(summary.lighthouse),
    axe: axeTable(summary),
    stats: statsTable(summary, previousDir),
    errors: errorList(summary),
  };
  const viewports: ViewportRows[] = Object.entries(summary.viewports).map(([name, v]) => ({
    vars: {
      viewport: name,
      tier: v.tier,
      size: `${v.size.width} x ${v.size.height}`,
    },
    stops: Object.entries(v.stops).map(([id, stop]) => ({
      stop: id,
      png: `\`${runPath}/${stop.png}\``,
      thumb: name === 'desktop' ? `\`${runPath}/${id}-thumb.png\`` : '',
      previousShot: previousShot(stop.png, name, id, false),
      reference: reference(id, name, false),
    })),
    dialogs: Object.entries(v.dialogs).map(([id, dialog]) => ({
      stop: id,
      png: `\`${runPath}/${dialog.png}\``,
      previousShot: previousShot(dialog.png, name, id, true),
      reference: reference(id, name, true),
    })),
  }));
  return renderTemplate(template, scalars, viewports);
}
