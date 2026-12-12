# Content update runbook

How to change what the gallery says, from a one-word fix to Emeka's next job, the same day. Written in WP-35 (R1) for v1.3.0 and rehearsed end to end on a throwaway branch (the log is in `review/reports/WP-35.json`). ARCHITECTURE §15.3 is the short form of this page; this page wins on detail.

One typed file, `src/content/resume.ts`, drives everything: the 3D gallery and its stop cards, the story dialogs and `/exhibit/<id>/` pages, `/resume/`, `dist/resume.pdf`, `resume/resume.tex`, JSON-LD, meta tags, the OG images and the sitemap. Nothing in the scene has a hand-typed coordinate: `computeLayout` derives every position from the content (EXPERIENCE §2.7).

Ground rules for every change:

- **Never invent facts about Emeka.** Unknowns are written `[placeholder: ...]`. New first-person copy, new bullets and new exhibit copy carry `draft: true` until Emeka approves them. `RELEASE=1 npm run check:copy` blocks production while any draft or placeholder remains.
- **No em dashes** (U+2014) anywhere, and **never the phone number** (it lives only in `RESUME_PHONE` for `npm run resume:private`).
- **Ids are public URLs** (`/exhibit/<id>/`). Never rename or reuse one; a new entry appends a new id.
- Each role edits only its own paths (`OWNERS.json`). The "who" column below says whose commit each change is.
- Run `npm run verify` before every commit.

## Contents

1. [Small edits](#small-edits) (a bullet, a date, a tag, an email)
2. [Adding a new job: the ten steps](#adding-a-new-job-the-ten-steps)
3. [Building the new exhibit object](#building-the-new-exhibit-object) (code or Blender)
4. [Other structural changes](#other-structural-changes) (a project, a volunteer role, a role that ends)
5. [Dated checklist](#dated-checklist)
6. [What the practice run taught](#what-the-practice-run-taught)

## Small edits

Text-only changes to an existing entry (a bullet, a caption, a tag, a date, `contact.email`):

1. Edit `src/content/resume.ts`. New or rewritten first-person copy gets `draft: true`.
2. `npm test`. The content tests in `src/content/*.test.ts` pin some approved values on purpose (artwork titles, the trim candidates, which bullets print). When a test fails because the approved content changed, update that assertion in the same commit and say so in the message.
3. `npm run build`. It regenerates `resume/resume.tex` and checks that `dist/resume.pdf` is one page. If the PDF gate fails, see step 6 below.
4. `npm run og` when a title, role, organization or dates changed (the OG cards show them). Commit `public/og/` with the content change. A unit test fails with "run npm run og" when you forget.
5. Commit `resume.ts`, `resume/resume.tex` and `public/og/` together. Emeka approves the new copy, then the draft flags come off in a follow-up commit.

## Adding a new job: the ten steps

The example id is `new-co`. Pick a short, lowercase, kebab-case id for the organization (like `verafin` or `cfia`). Measured in the rehearsal on v1.3.0: the new job takes the first aisle position, and **every later main stop moves 12 m down the aisle** (lobby stays at z 4; the new job's camera takes z -7.2; Verafin moves from z -7.2 to -19.2, and so on to the desk, -64 to -76). Sides re-alternate from the newest (right), the doors and both wings follow their `after` anchors, and the Foundations room and desk follow the last work exhibit.

| # | Step | Command or file | Who |
|---|---|---|---|
| 1 | Append the id | `src/content/ids.ts` | R1 |
| 2 | Add the entry, past-tense the previous role | `src/content/resume.ts` | R1, then Emeka |
| 3 | Run the unit tests; owners update the tests that pin today's catalogue | `npm test` | R1, R3, R4, R6, R9 |
| 4 | Update the layout snapshot in its own reviewed commit | `npx vitest run --project unit -u src/museum/rail/layout.test.ts` | R4 |
| 5 | Scaffold the exhibit folder and ask for a builder brief | `npm run new:exhibit -- new-co` | R1, then R0 and R5 |
| 6 | Build, pass the one-page PDF gate, commit `resume.tex` | `npm run build` | R1 |
| 7 | Regenerate the OG images | `npm run og` | R1 (or R9) |
| 8 | Add the stop to the visual spec; CI rebaselines changed stops | `tests/e2e/visual.spec.ts`, `ci.yml` dispatch | R8 |
| 9 | One review round | `npm run review` | R11 |
| 10 | Release check before production | `RELEASE=1 npm run check:copy` | R1, Emeka |

### 1. Append the id (R1)

In `src/content/ids.ts`, add the id at the **end** of `EXHIBIT_IDS` (never in the middle, never renaming one):

```ts
// prettier-ignore
export const EXHIBIT_IDS = [
  'verafin', 'mysa', 'wailo', 'cfia',            // main aisle, newest first
  'klarup', 'finance-tracker',                   // projects wing
  'nsbe-mun', 'sdsj',                            // volunteer wing
  'mun', 'certifications',                       // end of the main track
  'new-co',                                      // appended (new job)
] as const;
```

The gallery order comes from `resume.ts`, not from this list.

### 2. Add the entry and past-tense the previous role (R1, then Emeka)

Add the entry at the **top** of `experiences` in `src/content/resume.ts` (newest first; the schema rejects any other order). Every field comes from Emeka; anything he has not given is a `[placeholder: ...]` inside a draft-flagged block.

```ts
{
  id: 'new-co',
  kind: 'work',
  role: '...',                    // exact title, as on the offer
  shortRole: '...',               // optional, for the hero line
  org: '...',
  employment: 'full-time',        // 'co-op' | 'internship' | 'full-time' | 'part-time'
  location: { city: '...', region: '..', mode: 'on-site' }, // 'on-site' | 'hybrid' | 'remote'
  dates: { start: 'YYYY-MM', end: 'present' },
  tense: 'present',
  bullets: [
    { text: '...', print: true, priority: 1, draft: true }, // 1 keep, 2 normal, 3 cut first
  ],
  exhibit: {
    title: '...',                 // the artwork title (EXPERIENCE §4 naming), agreed with R2
    caption: '...',               // one line, at most 140 characters
    story: [{ type: 'p', text: '...', draft: true }], // 60 to 110 words in total
    object: { text: '...', draft: true },             // one sentence about the object
    tags: ['...'],                // 1 to 8
    draft: true,
  },
},
```

Then:

- **The previous current role.** If its end date has passed (or ends with this change), rewrite its bullets and story in past tense and set `tense: 'past'`. From the month after its `dates.end`, `checkTemporal` fails every build until this is done. Verafin already went through this in v1.3.0 (see the dated checklist).
- **Light recipe (required, R3).** `STOP_RECIPES` in `src/museum/environment/lightRecipe.ts` is typed `Record<StopId, LightRecipe>`, so the typecheck fails until the new id has a line. Add `'new-co': exhibit(),` (R2 tunes the values later per ART_DIRECTION §4). Nothing else in `src/` needs a per-id entry on day one; the inspector views (`src/overlay/inspection.ts`, `StaticObjectViews.tsx`, R6) are added when the object is built.
- **Wings.** If a wing door sits `after` the previous newest job, decide with R0 whether it stays there (`wings[].after`); the default is to leave it, so the door moves 12 m with that job.

### 3. `npm test`, and the tests that pin today's catalogue

`npm test` runs the schema, order, ids, em dash, duration and tense checks, and they must pass. Expect, however, a large set of failures that are not bugs: about 60 unit tests across 20 files assert **today's** catalogue on purpose (spec tables from EXPERIENCE and ARCHITECTURE, exhibit numbers, light targets, the story order). The rehearsal with one new job failed these 64 tests in 20 files, and each owner updates their own in a separate commit, after reading the diff:

| Owner | Files (failing tests in the rehearsal) | What changes |
|---|---|---|
| R1 | `src/content/content.test.ts` (6), `schema.test.ts` (2), `selectors.test.ts` (14), `scripts/build-resume-tex.test.ts` (1) | id order, artwork titles, newest-first order, exhibit numbers, card table, hero line, print model and trim candidates, draft lists (`UNREVIEWED`) |
| R4 | `src/museum/rail/layout.test.ts` (10), `rail.test.ts` (2), `announce.test.ts` (1) | the EXPERIENCE §2.4 and §2.5 pose tables, door z, rooms, year strips, `ageT`, the §2.7 worked example, stop counts |
| R3 | `src/museum/environment/` `lightPlan` (6), `lightPools` (5), `lightRecipe` (2), `clearance`, `fixtureMatrices`, `labels`, `munTitle` (1 each); `src/museum/exhibits/_kit/` `placard` (3), `stopDistance` (3), `anatomy` (1) | light targets and warmth by age, wash and side bays by stop, fixture counts, wall titles and numbers, which exhibits mount at the lobby |
| R6 | `src/overlay/story.test.ts` (2), `StoryBody.test.ts` (1) | Newer and Older order: the new job is the first story |
| R9 | `src/seo/jsonLd.test.ts` (1) | the "no current role" case: with a current job, `worksFor` stays |

Two of the rehearsal's failures (`build-resume-tex` and one `selectors` test) came only from its `[placeholder` bullets reaching the print output; real bullets do not trip them. The R0 follow-up in `review/reports/WP-35.json` asks the owners to derive these expectations from the content (or a frozen fixture) so that a new job changes only the snapshot.

### 4. Layout snapshot, in its own commit (R4)

```sh
npx vitest run --project unit -u src/museum/rail/layout.test.ts
git diff src/museum/rail/__snapshots__/layout.test.ts.snap
```

Review the diff before committing: the new stop at `(2.4, -10)` on the right, every later main stop and slot exactly 12 m further (`z - 12`), sides swapped, wing rooms moved with their doors. Commit it alone, for example `test(rail): layout snapshot for new-co`, so the reviewer reads one diff.

### 5. Scaffold the exhibit (R1, then R0 and an R5 builder)

```sh
npm run new:exhibit -- new-co
npx vitest run --project unit src/museum/exhibits/_kit/registry.test.ts
```

The script refuses an id that is not kebab-case, not in `EXHIBIT_IDS`, or already has a folder. It writes `src/museum/exhibits/new-co/`:

- `index.ts`: the `defineExhibit` manifest with the placeholder budget (300 triangles, 2 draw calls, 0 MB textures, no motion).
- `NewCo.tsx`: renders the kit `Placeholder` crate, lifted into the slot bounds, so the stop keeps showing the walnut crate.
- `README.md`: slot bounds, budget, the `<MergeStatic>` draw-call rule, the Blender route and the link to `review/concepts/new-co.md`.

Before the scaffold exists, the kit shows the crate on its own and the stop card says "Installation in progress". After the scaffold, the crate is the exhibit itself, so the card line is blank while the crate stays (the rehearsal's stop measured 132 triangles, 2 draw calls, in bounds). Commit the folder (`feat(exhibits): scaffold new-co with the placeholder crate`), then ask R0 for a builder brief with R2's concept checklist. The object itself is the next section.

### 6. Build and the one-page PDF gate (R1)

```sh
npm run build
```

The build runs the content check, client and SSR builds, prerender (one page per exhibit, the new one included), `_headers`, `resume.tex`, the PDF, the bundle budgets and `check-copy`. A new job usually pushes the resume past one page, and the PDF gate fails loudly with a trim list, for example:

```
build-resume-pdf: Resume overflows by 30 px (about 2 lines). Trim candidates: wailo bullet 2 (priority 3), mysa bullet 4 (priority 3), ...
```

The build never drops a bullet for you. Trimming is a content decision: set `print: false` on the first named candidates (or shorten text), one at a time, and rebuild until the PDF is one page. In the rehearsal it took two (`wailo` bullet 2, then `mysa` bullet 4). Record the trims in `docs/RESUME_CHANGES.md`, update the content test that pins which bullets print, and confirm the trims with Emeka. Commit the regenerated `resume/resume.tex` (the CI latex job compiles it to one page). Never put the phone number in; `npm run resume:private` reads it locally from `RESUME_PHONE`.

### 7. OG images (R1, or R9)

```sh
npm run og
```

Writes `public/og/new-co.png` and rewrites `public/og/manifest.json`. Expect **every** card to change, because the exhibit numbers and the home card's role line shift. Commit all of `public/og/`.

### 8. Visual spec and rebaselines (R8)

`tests/e2e/visual.spec.ts` lists every stop in walking order and refuses to start (the whole Playwright run fails at collection) until the new stop is in `STOPS`. R8 adds it, right after `'lobby'`. Screenshot baselines come only from CI: dispatch `ci.yml` with `update-baselines: true` and `wp: <id>`; its `commit-baselines` job commits them. Every stop moved, so expect most stop and dialog baselines to change. Then `npm run e2e -- --grep @smoke` locally (`PORT=4175 --workers=2`, a built `dist/`).

### 9. One review round (R11)

`npm run review` captures every stop and dialog at four viewports with `stats()`, axe and Lighthouse into `review/runs/<date>/` (WP-34). Fix findings as `F-###` briefs.

### 10. Release check (R1, Emeka)

Emeka approves the new bullets, story and exhibit copy; R1 removes the draft flags and placeholders. Then:

```sh
RELEASE=1 npm run check:copy
```

It must pass before the PR to `main` (Emeka's go). Production deploys only from a push to `main`.

## Building the new exhibit object

The scaffold keeps the crate on view. An R5 builder replaces `NewCo.tsx` per a brief, under the exhibit rules (CLAUDE.md rule 8, ARCHITECTURE §7.5, lint-enforced): one sculptural object, at most one slow motion (`useExhibitClock()`), at most 20,000 triangles, the shared material library only, no lights, no logos, no text meshes, inside the slot bounds (standard: x and z in [-0.325, 0.325], y in [0.025, 0.675]). Static parts go inside `<MergeStatic>`. The manifest's `budget` states the measured numbers honestly.

### In code

Three primitives and kit helpers, like Mysa, Wailo or Verafin. Best for screens, text-like faces and anything interactive.

### In Blender (since v1.3.0)

Best where shape and detail carry the story (CFIA, KlarUp's foot; `docs/experiments/v1.3-results.md`). Worked example: `assets-src/blender/cfia.py` with `src/museum/exhibits/cfia/`.

1. **Set up bpy** (once per machine): `python3 -m venv ~/bpyenv && ~/bpyenv/bin/pip install bpy==5.3.1` (headless Blender 5.3 as a Python module; Cycles bakes on the CPU).
2. **Write the script**, `assets-src/blender/new-co.py`. The script is the source: it is reviewed like code and must rerun to byte-identical output. It writes `public/models/new-co/new-co.glb` with one named node per part (geometry, normals and UVs only, no materials) and one baked ambient occlusion atlas for the whole exhibit, `new-co-ao-1024.webp` (high tier) and `new-co-ao-512.webp` (other tiers). Run it: `~/bpyenv/bin/python assets-src/blender/new-co.py public/models/new-co`. Mind the frames: three's (x, y, z) is Blender's (x, -z, y).
3. **Optimize**: `npm run models:optimize` (glTF Transform 4.5.1, a pinned dev dependency) quantizes the `.glb` in place, then reads it back with `scripts/experiments/check-glb.mjs`. It skips a file that is already quantized: re-export from Blender before optimizing again. No Draco, meshopt or KTX2: their decoders need WebAssembly, which the self-only CSP blocks.
4. **Draw it**: in the component, `useBlenderScene('new-co', 'new-co', runtime.tier)` from `../_kit` returns the named nodes, their geometry (node transforms baked, so quantized models draw correctly) and the tier's `aoMap`. Give each part a library material with `useMaterialInstance(...)` and set its `aoMap` before the kit compiles the exhibit. For a single static part, `useBlenderPart(folder, name, tier)`. Motion stays in code: animated parts are separate named nodes that the exhibit clock moves.
5. **Texture budget**: one AO atlas per exhibit, so the manifest's `textureMB` is at most 6 (a 1024 px RGBA atlas with mipmaps is 5.6 MB on high; 1.4 MB at 512 px). The gallery totals in `perf/budgets.json` are 64 MB desktop and 40 MB mobile, measured at every stop by `tests/e2e/budgets.spec.ts`; v1.3.0's worst stop uses 26.8 and 18.8 MB. If more than about six exhibits move to Blender, load the 1024 px atlas only for the current stop.
6. **Test the model** like `cfia/model.test.ts`: parse the real `.glb` in Node (`parseBlenderScene`) and check the named meshes, UV sets, triangle budget and bounds.
7. **Serving** needs no change: `scripts/headers.ts` adds the `model/gltf-binary` type and the one-hour cache for every built `.glb`. Netlify does not compress `.glb`, so the optimizer is the only size lever.
8. **Check frame rate** on a real phone and laptop at the new stop (SwiftShader cannot measure it).

## Other structural changes

| Change | Steps |
|---|---|
| A new project | Append the id, add it to `projects` and to the projects wing `items` (newest first, at most 4 per wing), then steps 3 to 10. The wing room moves its plinths; the main aisle does not move. |
| A new volunteer role | Same, in `volunteer` and the volunteer wing `items`. |
| A role ends (job or volunteer) | Set `dates.end` to `YYYY-MM`, rewrite bullets and story in past tense, set `tense: 'past'`. "ON VIEW NOW" or "ONGOING" disappears by itself. Emeka approves the new sentences. |
| A wing moves | Change `wings[].after`; the door moves to the new midpoint and its room, plinths and stops follow (EXPERIENCE §2.2 rule 2). Snapshot update as in step 4. |
| Removing an entry | Only on Emeka's explicit request and with an R0 ruling (as for Safe Sip, F-035): the id leaves `EXHIBIT_IDS`, which changes a frozen contract. |

## Dated checklist

The same dates as `docs/MAINTENANCE.md` (WP-36), whose weekly `scheduled.yml` rebuild keeps the derived values (durations, "ON VIEW NOW", "ONGOING", the hero line, "expected") fresh. "Automatic" means a rebuild handles it with no content edit. Status as of 2026-12-11.

| When | Change | Who | Status |
|---|---|---|---|
| **Jan 2027** (first build after 2026-12) | Verafin to past tense: `tense: 'past'`, past-tense bullets, story "From September to December 2026, I was...". Without it, `checkTemporal` fails every build. | R1, Emeka | **Done in v1.3.0** (2026-12-10), so the January 2027 build check passes |
| Jan 2027 | "ON VIEW NOW" leaves Verafin; the hero line becomes "Most recently: ..." unless a new current role exists | Automatic | Pending (first build in January) |
| Jan 2027 or with the next job | A new Verafin exhibit object (`docs/FUTURE_IMPROVEMENTS.md` item 2), if Emeka has manager-cleared details | R0, R5, R2 | Backlog |
| **May 2027** (graduation month) | The degree prints "May 2027" without "Expected"; the hero drops "expected". Automatic, but rewrite the copy that still says "expect" or "student": the `mun` story ("where I expect to graduate in May 2027") and object text ("The degree is expected in May 2027."), the desk body ("I'm finishing my B.Eng ... in May 2027"), the lobby intro and `meta.description` ("Computer Engineering student"). Ask R2 whether "Work in Progress" keeps its title. Confirm with Emeka that the degree was conferred. | R1, R2, Emeka | Pending |
| After graduation (mid 2027) | The @mun.ca address (`contact.email`) may lapse: switch to Emeka's personal address (every mailto and the PDF header derive from it), rebuild, and replace any PDF he has sent out | R1, Emeka | Pending (CONTENT_DRAFT §7 item 15) |
| Whenever a volunteer role ends | Set its `dates.end` and `tense: 'past'`, past-tense the bullets and story. Today `nsbe-mun` (since 2026-01) and `sdsj` (since 2024-07) are both ongoing. | R1, Emeka | As needed |
| When project or certification dates arrive | Add `dates` to `klarup` and `finance-tracker` (reorder the wing newest first); add certification `date`, `issuer`, `url`, and a renewal row here | R1 | As needed |
| When a new job starts | The ten steps above | R1, then the owners | As needed |

To check the tense rule ahead of time, build with a future date: `BUILD_DATE=2027-01-05 npm run build`.

## What the practice run taught

The WP-35 rehearsal added a fake job (`practice-co`) on a local scratch branch, ran every step, and then deleted the branch. Nothing from it was committed. It found:

- The site itself works on day one: the build, prerender, PDF gate (after two trims), budgets, `check-copy`, OG images and the desktop `@smoke` specs all pass, the new stop shows the crate, and every later stop moved exactly 12 m.
- Two code tables need the new id before anything runs: `STOP_RECIPES` (typecheck, R3) and the `STOPS` list in `tests/e2e/visual.spec.ts` (Playwright refuses to start, R8).
- About 60 unit tests pin today's catalogue (step 3). Until their owners derive them from the content, a new job is a multi-owner change, not a one-person same-day edit.
