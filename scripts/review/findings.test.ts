// WP-34 A3: review/findings.schema.json is the generated form of the zod schema, and both accept
// the committed review/findings.json and reject a malformed finding.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FINDINGS_FILE, Findings, SCHEMA_FILE, serializeSchema } from './findings';

const findings = JSON.parse(readFileSync(FINDINGS_FILE, 'utf8')) as Record<string, unknown>[];
const committed = readFileSync(SCHEMA_FILE, 'utf8');
const fromJson = z.fromJSONSchema(JSON.parse(committed) as Parameters<typeof z.fromJSONSchema>[0]);

describe('findings schema', () => {
  it('is up to date (npx tsx scripts/review/findings.ts --write)', () => {
    expect(committed).toBe(serializeSchema());
  });

  it('validates the committed review/findings.json (zod and the JSON Schema)', () => {
    const parsed = Findings.safeParse(findings);
    expect(parsed.success ? [] : z.prettifyError(parsed.error)).toEqual([]);
    expect(fromJson.safeParse(findings).success).toBe(true);
  });

  it('names the brief fields', () => {
    const schema = JSON.parse(committed) as {
      items: { properties: Record<string, { enum?: string[] }>; required: string[] };
    };
    expect(Object.keys(schema.items.properties)).toEqual(
      expect.arrayContaining(['id', 'severity', 'stop', 'viewport', 'path', 'evidence', 'expected', 'check', 'status', 'round', 'reopened']),
    );
    expect(schema.items.required).toEqual(
      expect.arrayContaining(['id', 'severity', 'stop', 'viewport', 'path', 'evidence', 'expected', 'check', 'status', 'round']),
    );
    expect(schema.items.properties.severity?.enum).toEqual(['P0', 'P1', 'P2', 'P3']);
    expect(schema.items.properties.status?.enum).toEqual(
      expect.arrayContaining(['open', 'fixed', 'verified', 'wontfix']),
    );
  });

  it.each([
    ['a severity outside P0 to P3', (f: Record<string, unknown>) => (f.severity = 'P4')],
    ['an unknown status', (f: Record<string, unknown>) => (f.status = 'done')],
    ['a missing check', (f: Record<string, unknown>) => delete f.check],
    ['a malformed id', (f: Record<string, unknown>) => (f.id = 'F-7')],
    ['a fractional round', (f: Record<string, unknown>) => (f.round = 1.5)],
    ['a negative reopened count', (f: Record<string, unknown>) => (f.reopened = -1)],
  ])('rejects %s', (_, breakIt) => {
    const copy = structuredClone(findings);
    breakIt(copy[0]!);
    expect(Findings.safeParse(copy).success).toBe(false);
    expect(fromJson.safeParse(copy).success).toBe(false);
  });

  it('rejects a duplicate id', () => {
    const copy = structuredClone(findings);
    copy.push({ ...copy[0]! });
    expect(Findings.safeParse(copy).success).toBe(false);
  });
});
