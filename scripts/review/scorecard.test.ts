// WP-34: the scorecard template fills completely from a summary, and the R11 template keeps the
// columns and checklist the brief names.
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { MuseumStats } from '../../src/app/testHooks';
import { parseReferenceStills, renderScorecard, renderTemplate } from './scorecard';
import type { Summary } from './summary';

const TEMPLATE = readFileSync(new URL('../../review/TEMPLATE_SCORECARD.md', import.meta.url), 'utf8');
const ART = readFileSync(new URL('../../docs/ART_DIRECTION.md', import.meta.url), 'utf8');

const stats = (calls: number) =>
  ({ calls, triangles: 1000, textureMB: 10, mounted: ['verafin'] }) as unknown as MuseumStats;

function summary(): Summary {
  const record = (name: string) => ({
    tier: name === 'desktop' ? 'high' : 'medium',
    size: { width: 1440, height: 900, deviceScaleFactor: 1 },
    url: '/?test=1&mode=museum',
    load: { readyMs: 9000, firstLoadKB: 580, walkKB: 820 },
    stops: {
      lobby: { png: `lobby-${name}.png`, stats: stats(100) },
      verafin: { png: `verafin-${name}.png`, stats: stats(90) },
    },
    dialogs: { verafin: { png: `verafin-dialog-${name}.png` } },
    axe: {
      lobby: [],
      verafin: [{ id: 'color-contrast', impact: 'serious', help: 'h', targets: ['#card'] }],
      'dialog-verafin': [],
    },
    errors: name === 'pixel7' ? ['console: boom'] : [],
    durationS: 60,
  });
  return {
    date: '2026-12-11',
    commit: 'abcdef1234567890',
    dirty: false,
    version: '1.3.0',
    stops: ['lobby', 'verafin'],
    dialogs: ['verafin'],
    viewports: { desktop: record('desktop'), pixel7: record('pixel7') },
    lighthouse: null,
    durationS: 300,
  };
}

describe('renderTemplate', () => {
  it('repeats viewport, stop and dialog blocks and fills placeholders', () => {
    const out = renderTemplate(
      '<!-- note -->\n# {{run}}\n<!-- each viewport -->\n## {{viewport}}\n<!-- each stop -->\n- {{stop}} {{png}}\n<!-- end stop -->\n<!-- each dialog -->\n* {{stop}}\n<!-- end dialog -->\n<!-- end viewport -->\nend\n',
      { run: 'r1' },
      [
        { vars: { viewport: 'a' }, stops: [{ stop: 's1', png: 'p1' }, { stop: 's2', png: 'p2' }], dialogs: [{ stop: 's1' }] },
        { vars: { viewport: 'b' }, stops: [{ stop: 's3', png: 'p3' }], dialogs: [] },
      ],
    );
    expect(out).toBe('# r1\n## a\n- s1 p1\n- s2 p2\n* s1\n## b\n- s3 p3\nend\n');
  });

  it('fails on an unknown placeholder or a stray block marker', () => {
    expect(() => renderTemplate('{{nope}}', {}, [])).toThrow(/unknown \{\{nope\}\}/);
    expect(() => renderTemplate('<!-- each stop -->x<!-- end stop -->', {}, [])).toThrow(/block marker/);
  });
});

describe('parseReferenceStills', () => {
  it('reads the approved stills of ART_DIRECTION section 10', () => {
    const stills = parseReferenceStills(ART);
    expect(stills.length).toBeGreaterThanOrEqual(10);
    expect(stills).toContainEqual({
      stop: 'lobby',
      dialog: false,
      viewport: 'desktop',
      path: 'review/runs/2026-10-24-g4r1/stills/01-lobby-desktop.png',
    });
    expect(stills).toContainEqual(expect.objectContaining({ stop: 'lobby', viewport: 'pixel7' }));
    expect(stills).toContainEqual(expect.objectContaining({ stop: 'wailo', dialog: true }));
  });
});

describe('renderScorecard', () => {
  it('fills the R11 template from a summary, with previous-round stats and reference stills', async () => {
    const previous = await mkdtemp(join(tmpdir(), 'prev-'));
    try {
      // A capture.spec round: per-stop JSON, PNGs absent (gitignored, not in this checkout).
      await writeFile(join(previous, 'lobby-desktop.json'), JSON.stringify({ stats: stats(109) }));
      await writeFile(join(previous, 'verafin-desktop.json'), JSON.stringify({ stats: stats(90) }));
      const md = renderScorecard({
        template: TEMPLATE,
        summary: summary(),
        runPath: 'review/runs/2026-12-11',
        previousPath: 'review/runs/2026-10-27-g4r2',
        previousDir: previous,
        references: parseReferenceStills(ART),
      });
      expect(md).not.toMatch(/\{\{|<!--/);
      expect(md).not.toContain('\u2014');
      expect(md).toContain('# Experience review 2026-12-11');
      expect(md).toContain('`abcdef1`, version 1.3.0');
      expect(md).toContain('## Scores: desktop (1440 x 900, tier high)');
      expect(md).toContain('## Scores: pixel7 (1440 x 900, tier medium)');
      // Per stop: previous round, reference still and shot pre-filled; score cells empty.
      expect(md).toContain(
        '| lobby | | | | | | | | `review/runs/2026-10-27-g4r2/lobby-desktop.png` | `review/runs/2026-10-24-g4r1/stills/01-lobby-desktop.png` | `review/runs/2026-12-11/lobby-desktop.png` |',
      );
      expect(md).toContain('| lobby | | | | | | `review/runs/2026-12-11/lobby-thumb.png` |');
      expect(md).toContain('| verafin | | | | `review/runs/2026-10-27-g4r2/verafin-dialog-desktop.png` |');
      // pixel7 had no capture in the previous round: no previous path.
      expect(md).toContain('| lobby | | | | | | | |  |');
      expect(md).toContain('| lobby | 109 to **100** | 1000 | 10.0 | 1 |');
      expect(md).toContain('- desktop `verafin`: color-contrast (serious): #card');
      expect(md).toContain('- pixel7: console: boom');
      expect(md).toContain('_Lighthouse was skipped in this run');
      // Brief: comparison columns, averages and the PLAN section 6 item 5 checklist.
      for (const text of [
        'Previous round',
        'Reference still',
        '## Averages',
        '## Stop-rule checklist (PLAN section 6 item 5)',
        'At most 2 new P2 this round.',
        'Every average (per viewport and overall) is at least 4.0.',
        'reopened a second time',
      ]) {
        expect(md).toContain(text);
      }
    } finally {
      await rm(previous, { recursive: true, force: true });
    }
  });
});
