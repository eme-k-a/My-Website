# Review rubric and scoring protocol (R11)

The rubric itself is `docs/ART_DIRECTION.md` section 7: six dimensions, D1 to D6, scored 1 to 5 with anchors at 1, 3 and 5. This file does not restate the anchors; it records how R11 applies them, so every round is scored the same way.

| Dim | Name | Judged from |
|---|---|---|
| D1 | Gallery mood | the stop shot |
| D2 | Composition and framing | the stop shot (framing point: 62% of the width on desktop, 36% of the height on phone) |
| D3 | Legibility | the stop shot, plus the dialog shot for exhibits |
| D4 | Story clarity | the stop shot read against the card and EXPERIENCE section 4 |
| D5 | Craft consistency | the stop shot, compared with the other stops of the same round |
| D6 | Object read | desktop: the 320 px grayscale thumbnail of the desktop shot; Pixel 7: the Pixel 7 shot at reduced size |

## Capture

- One command: `npm run review` (WP-34, `scripts/review/capture.ts`). It builds (`--no-build` reuses `dist/`), serves `dist/` with the production headers on a free port, and writes `review/runs/<YYYY-MM-DD>/` (a second run the same day gets `-2`; `--label=x` names it `<date>-x`). URLs carry `?test=1&mode=museum` (frozen clock, seeded noise, DPR 1, no idle motion), so two runs on one commit give the same images.
- Viewports: `desktop` 1440 x 900 at `tier=high` (most desktop visitors get high, and SwiftShader at medium is not what they see), `laptop` 1280 x 720 at medium, `pixel7` (412 x 839 CSS px) and `pixel7-landscape` (863 x 360) at the default medium.
- Every stop (`EXHIBIT_IDS` plus `STOP_ONLY_IDS` in `src/content/ids.ts`) and every exhibit's story dialog on each viewport: `<stop>-<viewport>.png` and `<stop>-dialog-<viewport>.png`, `stats()` per stop and axe (the ARCHITECTURE section 13.7 tags) per state, all in `summary.json`. Lighthouse runs the repo's `lighthouserc.cjs` (mobile) and `lighthouserc.desktop.cjs` against the same server; the packet keeps the median run's category scores and the `lhci assert` result, and the full reports stay in the gitignored `.lighthouseci/review/<run>/`.
- D6 thumbnails: `sharp(<stop>-desktop.png).resize(320).grayscale()`, written as `<stop>-thumb.png`.
- `scorecard.md` is `review/TEMPLATE_SCORECARD.md` with the run's paths, the previous round's shots, the reference stills of `docs/ART_DIRECTION.md` section 10, the Lighthouse and axe tables and the `stats()` deltas filled in. R11 fills the score and reason cells.
- Completeness: `npx tsx scripts/review/check.ts <run folder>` prints `summary ok`. The runner exits non-zero when the packet is incomplete (a stop that did not settle, a missing dialog, no Lighthouse scores) and lists what is missing.
- PNGs are gitignored (`review/runs/**/*.png`); `summary.json` and `scorecard.md` are committed. Approved reference stills are force-added once, by R0.
- The committed CI baselines (`tests/e2e/__screenshots__/visual.spec.ts/`) are read as a cross-check. They are tier medium on both projects and mask the canvas in dialog shots, so they never replace the capture.
- Rounds before WP-34 used `tests/e2e/capture.spec.ts` (`@capture`, `CAPTURE_DIALOGS=1`), which wrote `<stop>-<project>.json` per stop instead of `summary.json`. The runner reads both formats when it compares with the previous round.

## Scoring

1. Every cell (stop x D1 to D6 x desktop and Pixel 7) gets a score from 1 to 5 in half points, a one-line reason, and the screenshot path it rests on. A score without a path does not count.
2. Scores are relative to the anchors, never absolute: 3 means the 3 anchor describes the shot; 4 means it is clearly past the 3 anchor but misses at least one clause of the 5 anchor; 5 means every clause of the 5 anchor holds.
3. Copy that is draft or a `[placeholder: ...]` is not scored as a defect. Copy that invents facts about Emeka or overstates the Verafin work is a P0.
4. Stops outside the round's scope (for G2: `mysa`, a placeholder; from round 2 also `sdsj`, a placeholder crate until WP-23) are captured for context and may carry findings, but are not scored and do not enter the averages.
5. Dialogs are reviewed for D2 and D3 and may carry findings. They are not a separate row in the averages; a dialog defect is filed as a finding against its stop.
6. A round is compared with the previous scorecard and with the approved reference stills in `docs/ART_DIRECTION.md` section 10; the scorecard says what moved and why.

## Averages

All averages are plain arithmetic means of the half-point scores, reported to two decimals and never rounded up:

- per stop and viewport: the mean of its six scores;
- per stop: the mean of its twelve scores (both viewports);
- per dimension: the mean over all scored stops, for each viewport and for both together;
- per viewport: the mean of all its scores;
- overall: the mean of every scored cell (for G2 round 1: 6 stops x 6 dimensions x 2 viewports = 72 cells; from round 2, after F-035 removed safe-sip: 5 stops, 60 cells).

When the scored set changes between rounds, the scorecard also recomputes the previous round on the new set, so the comparison is like for like.

Gate G2 needs an overall average of at least 3.5, no open P0 or P1, and Emeka's approval of the reference stills and the preview. The improvement loop stops after two consecutive rounds with no new P0 or P1, at most two new P2 and averages of at least 4.0 (PLAN section 6).

## Severities

| Severity | Meaning | Examples |
|---|---|---|
| P0 | Broken or inaccessible | a stop that does not render, text under 4.5:1, content that exists only in WebGL, invented facts, detection imagery for Verafin, a phone number |
| P1 | Visibly wrong or over budget | the stop's object hidden by the card, text drawn over text, labels cut by the viewport or covered by the HUD, a tier that changes the room's character, a budget exceeded |
| P2 | Polish | an artifact or composition issue that a careful visitor notices but that does not break the stop |
| P3 | Idea | a taste suggestion; never blocks a gate |

## Findings

Each finding goes in `review/findings.json`, validated by `review/findings.schema.json` (generated from `scripts/review/findings.ts`; `npx tsx scripts/review/findings.ts` checks the file, and the unit tests run the same check). Required: `id`, `severity` (P0 to P3), `stop`, `viewport`, `path`, `evidence`, `expected`, `check`, `status`, `round`. Optional: `title`, `reopened`, `owner`, `gate`, `resolution`, and per-round notes such as `round2` or `g4r1`.

- `path` is the repo path most likely responsible, so R0 can scope an `F-###` brief to its owner. `check` says how the fix is verified.
- Ids continue the project-wide `F-###` sequence (F-001 to F-019 were filed by R0 before WP-19) and are never reused.
- `status`: `open` when filed; `fixed` when its `fix(F-###)` commit lands; `verified` when R11 confirms it in a later round; `wontfix` when an R0 ruling keeps the behaviour; `withdrawn` when the finding was wrong or its subject was removed (F-029, with Safe Sip). Only R11 sets `verified`, and only from a capture of a later round.
- `round` is the review round that filed it (0: filed by R0 or a builder outside a round).
- `reopened` counts how often a `fixed` or `verified` finding came back. Each reopening sets `status` back to `open` and adds one.

## Loop protocol (PLAN section 6)

1. **Capture**: `npm run review` on the commit under review, after every content change and once a month after launch (PLAN section 6 item 6), and for every review round of a milestone.
2. **Score**: R11 fills `scorecard.md` in the run folder, as above, comparing with the previous round and the reference stills.
3. **File**: new findings go in `review/findings.json`; R0 writes a brief `docs/wp/F-###.md` for each, scoped to the owner globs of its `path`.
4. **Fix**: **at most one fixer per owner area** (role in `OWNERS.json`), and **at most 5 fixers at once**. Findings of one owner area go to the same fixer in severity order. Each fix is a `fix(F-###)` commit with the trailer `WP: F-###`, plus a test or a justified rebaseline (baselines only from CI). The fixer sets `status` to `fixed`.
5. **Re-verify**: the next round's capture shows each `fixed` finding; R11 sets `verified`, or reopens it (`status: open`, `reopened` plus one). **A finding reopened twice (`reopened: 2`) leaves the loop and goes to Emeka as a taste call**: R0 adds it to `docs/FUTURE_IMPROVEMENTS.md` and no fixer takes it again until Emeka decides.
6. **Stop** after two consecutive rounds with no new P0 or P1, at most two new P2, every average at least 4.0 and every gate green (the checklist in the scorecard). **At most 3 rounds per milestone**; leftovers go to Emeka's backlog (`docs/FUTURE_IMPROVEMENTS.md`).
