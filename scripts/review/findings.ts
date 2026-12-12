// The findings format (WP-34, R11 format in R8 code; PLAN §6 item 3, review/rubric.md). The zod
// schema below is the source; review/findings.schema.json is generated from it
// (`npx tsx scripts/review/findings.ts --write`) and a unit test keeps the two equal and
// validates review/findings.json against both. Findings may carry per-round notes (`round2`,
// `g3r1`, `g4r2` and so on) and other annotations, so extra fields are allowed.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'zod';

const text = z.string().trim().min(1);

export const Severity = z
  .enum(['P0', 'P1', 'P2', 'P3'])
  .describe('P0 broken or inaccessible, P1 visibly wrong or over budget, P2 polish, P3 idea');

export const Status = z
  .enum(['open', 'fixed', 'verified', 'wontfix', 'withdrawn'])
  .describe(
    'open: filed; fixed: a fix(F-###) commit landed; verified: R11 re-checked it in a later round; wontfix: a ruling keeps it; withdrawn: the finding was wrong or its subject was removed',
  );

export const Finding = z
  .object({
    id: z
      .string()
      .regex(/^F-\d{3}$/)
      .describe('F-### in the project-wide sequence'),
    severity: Severity,
    title: text.optional().describe('One line'),
    stop: text.describe('Stop id(s) or a description of the states affected'),
    viewport: text.describe('Viewport(s), tier or CI project'),
    path: text.describe('Repo path most likely responsible, which scopes the F-### brief'),
    evidence: text.describe('What was seen, citing the screenshot or run that shows it'),
    expected: text.describe('What should be seen instead, citing the spec'),
    check: text.describe('How the fix is verified'),
    status: Status,
    round: z
      .number()
      .int()
      .min(0)
      .describe('Review round that filed it (0: filed by R0 or a builder outside a round)'),
    reopened: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('Times reopened after a fix; at 2 it becomes a taste call for Emeka'),
    owner: text.optional().describe('Role that owns the fix, e.g. R8'),
    gate: text.optional().describe('Gate or milestone it was filed against'),
    resolution: text.optional().describe('How it was fixed, ruled or withdrawn'),
  })
  .loose();
export type Finding = z.infer<typeof Finding>;

export const Findings = z.array(Finding).superRefine((findings, ctx) => {
  const seen = new Set<string>();
  findings.forEach((f, i) => {
    if (seen.has(f.id)) ctx.addIssue({ code: 'custom', message: `duplicate id ${f.id}`, path: [i] });
    seen.add(f.id);
  });
});

/** The JSON Schema written to review/findings.schema.json. */
export function findingsJsonSchema(): Record<string, unknown> {
  return {
    ...z.toJSONSchema(Findings, { target: 'draft-2020-12' }),
    $id: 'review/findings.schema.json',
    title: 'Review findings (review/findings.json)',
    description:
      'Generated from scripts/review/findings.ts by `npx tsx scripts/review/findings.ts --write`; do not edit by hand. Ids are unique (checked by the zod schema and the unit test).',
  };
}

export const serializeSchema = (): string => `${JSON.stringify(findingsJsonSchema(), null, 2)}\n`;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SCHEMA_FILE = join(ROOT, 'review', 'findings.schema.json');
export const FINDINGS_FILE = join(ROOT, 'review', 'findings.json');

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(resolve(entry)).href) {
  if (process.argv.includes('--write')) {
    await writeFile(SCHEMA_FILE, serializeSchema());
    console.log(`wrote ${SCHEMA_FILE}`);
  }
  const parsed = Findings.safeParse(JSON.parse(await readFile(FINDINGS_FILE, 'utf8')));
  if (!parsed.success) {
    console.error(z.prettifyError(parsed.error));
    process.exit(1);
  }
  console.log(`findings ok (${parsed.data.length})`);
}
