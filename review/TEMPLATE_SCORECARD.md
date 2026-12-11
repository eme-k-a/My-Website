<!--
Scorecard template (WP-34, R11). `npm run review` copies it to review/runs/<run>/scorecard.md and
fills every placeholder (double braces) and repeated block (scripts/review/scorecard.ts). R11 then fills the
empty score and reason cells, following review/rubric.md. Edit this template, never the code, to
change the format; an unknown placeholder fails the run.
-->
# Experience review {{run}}

- Date: {{date}}. Reviewer: R11, round _n_ of at most 3 for this milestone (or the after-launch round for _content change / monthly_). Protocol: `review/rubric.md`; rubric: `docs/ART_DIRECTION.md` section 7.
- Build: `{{commit}}`{{dirty}}, version {{version}}, captured with `npm run review` in {{durationMin}} min.
- Packet: `{{runPath}}/summary.json` ({{viewportCount}} viewports, {{stopCount}} stops and {{dialogCount}} dialogs each, `stats()` per stop, axe per state, Lighthouse). PNGs are gitignored; the desktop D6 thumbnails are `<stop>-thumb.png`.
- Previous round: {{previous}}. Reference stills: `docs/ART_DIRECTION.md` section 10 (pre-filled below where one exists).
- Scored set: _list the scored stops and viewports; say what is out of scope and why (rubric, Scoring item 4)._

## Result

| Input | Value | Bar | Pass |
|---|---|---|---|
| Overall average | | at least 4.0 (loop stop rule) | |
| New P0 / P1 this round | | 0 / 0 | |
| New P2 this round | | at most 2 | |
| Gates (CI on this commit) | | all green | |

_One paragraph: what moved since the previous round and why, relative to the anchors, never absolute._

<!-- each viewport -->
## Scores: {{viewport}} ({{size}}, tier {{tier}})

Each score is 1 to 5 in half points. A score counts only with its reason below and the shot it cites.

| Stop | D1 | D2 | D3 | D4 | D5 | D6 | Avg | Previous round | Reference still | Shot |
|---|---|---|---|---|---|---|---|---|---|---|
<!-- each stop -->
| {{stop}} | | | | | | | | {{previousShot}} | {{reference}} | {{png}} |
<!-- end stop -->
| **Dimension avg** | | | | | | | | | | |

Reasons ({{viewport}}): one line per cell, citing the shot (for D6 on desktop, the thumbnail).

| Stop | D1 Gallery mood | D2 Composition | D3 Legibility | D4 Story clarity | D5 Craft | D6 Object read |
|---|---|---|---|---|---|---|
<!-- each stop -->
| {{stop}} | | | | | | {{thumb}} |
<!-- end stop -->

Dialogs ({{viewport}}): D2 and D3 only, not averaged; a dialog defect is filed against its stop.

| Exhibit | D2 | D3 | Reason | Previous round | Reference still | Shot |
|---|---|---|---|---|---|---|
<!-- each dialog -->
| {{stop}} | | | | {{previousShot}} | {{reference}} | {{png}} |
<!-- end dialog -->

<!-- end viewport -->
## Averages

Plain means of the half-point scores, two decimals, never rounded up (rubric, Averages). When the scored set changed, recompute the previous round on the new set.

| Viewport | D1 | D2 | D3 | D4 | D5 | D6 | Viewport avg | Previous round |
|---|---|---|---|---|---|---|---|---|
<!-- each viewport -->
| {{viewport}} | | | | | | | | |
<!-- end viewport -->
| **All** | | | | | | | **overall** | |

## Stop-rule checklist (PLAN section 6 item 5)

The loop stops after two consecutive rounds that each pass every line. Cap: 3 rounds per milestone; leftovers go to Emeka's backlog.

- [ ] No new P0 this round.
- [ ] No new P1 this round.
- [ ] At most 2 new P2 this round.
- [ ] Every average (per viewport and overall) is at least 4.0.
- [ ] Every gate is green (CI on the captured commit: verify, build, e2e shards, Lighthouse).
- [ ] The previous round also passed every line above (then the loop stops).
- [ ] Rounds this milestone: _n_ of 3.
- [ ] No finding was reopened a second time (if one was, it goes to Emeka as a taste call).

## Lighthouse

{{lighthouse}}

## axe per state

{{axe}}

## Capture errors

{{errors}}

## stats() per stop, against the previous round

{{stats}}

## Findings re-checked

| Id | Severity | Status before | Status now | Evidence |
|---|---|---|---|---|

## New findings

Filed in `review/findings.json` (schema `review/findings.schema.json`), each with a brief `docs/wp/F-###.md` scoped to the owner of its `path`.

| Id | Severity | Stop | Viewport | Path | Summary |
|---|---|---|---|---|---|

## Next

_Which fixes run in parallel (at most one fixer per owner area, at most 5 at once), and whether another round is due._
