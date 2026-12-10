# cfia: "The Ticket Spindle" (No. 04)

Spec: `docs/spec/EXPERIENCE.md` §4.4. Work package: `docs/wp/WP-21.md`. Concept checklist and R2 verdict: [`review/concepts/cfia.md`](../../../../review/concepts/cfia.md).

## Concept

Steady, methodical resolution of high-volume support tickets for a distributed team: where the career began. A brass desk spindle stands on a walnut box with a stack of paper tickets impaled on it, each with a blank graphite stamp in its corner. Every 6 s a new ticket slides down the spindle and the whole stack sinks one pitch into the box, so the visible count never changes. No counter, no number, no "RESOLVED" or any other text, no monitor, pin-light ring or figures. The case gets the warmest light in the building (age parameter 1); the warmth comes from the light, not from new colors.

## Object description (DOM, `exhibit.object`)

"Paper tickets settle one by one onto a brass desk spindle, each stamped in its corner: steady, methodical support for a distributed team."

## Slot and bounds

Standard slot (EXPERIENCE §5.3), local meters, origin at the plinth top center, +Z toward the stop camera: x and z in [-0.325, 0.325], y in [0.025, 0.675].

v1.3 Blender test: every part is modelled in `assets-src/blender/cfia.py` (run with the `bpy` 5.3.1 package) and exported to `public/models/cfia/cfia.glb`, one named node per part, plus one baked ambient occlusion atlas (`cfia-ao-1024.webp` on high, `cfia-ao-512.webp` otherwise). The kit's `useBlenderScene` loads both. The envelope is the v1.2 one (`spindle.ts`), checked against the file by `model.test.ts`.

| Node      | Material (`PART_MATERIALS`) | Model                                                                                                                                                      |
| --------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `box`     | `walnut`                    | Lidded box 0.34 x 0.26 x 0.26, y 0.025 to 0.285: recessed foot band, body 1.5 mm inside the lid, a shadow seam under the lid, rounded top edge, flat top   |
| `spindle` | `brass`                     | One turned piece: base disc r 0.05 with a chamfered rim and a ring groove (top y 0.291), a fillet into the rod (r 0.007), a drawn point to y 0.665         |
| `ticket`  | `paper`                     | 0.17 x 0.004 x 0.115 card with rounded right corners, a torn stub edge on the left and a softened arris; 15 instances (14 stacked plus the falling one)    |
| `stamp`   | `ceramicGraphite`           | Blank double-ruled mark 0.05 x 0.0005 x 0.02 (a heavy outer rule, a fine inner rule, nothing inside) on each ticket's front right corner, turned 8 degrees |

Every mesh carries two UV sets: TEXCOORD_0 maps the walnut grain (box projection, bands along x), TEXCOORD_1 is the shared AO atlas, so one texture serves all four parts. The tickets keep v1.2's placement: 14 stacked from y 0.292 at a 0.009 pitch plus the falling one, seeded yaw within 12 degrees, offset within 4 mm.

Measured under `?test=1` (`stats().exhibits.cfia`): `inBounds: true`, 8,704 triangles (box 1,220, spindle 1,184, 15 x ticket 228, 15 x stamp 192), 4 draw calls. Overall box: x -0.17 to 0.17, y 0.025 to 0.665, z -0.13 to 0.13 (the falling ticket starts at y 0.60).

## Budget

`index.ts`: 10,000 triangles, 6 draw calls, 6 MB textures. Actual 8,704 triangles, 4 draw calls, 5.6 MB (the 1024 px atlas with mipmaps; 1.4 MB at 512 px). Lazy chunk `TicketSpindle`: 1.67 KB gzip of the 40 KB limit; the model is 114 KB (41 KB gzipped) and the atlas 31 KB (high) or 9 KB.

## Materials

`walnut`, `brass`, `paper`, `ceramicGraphite` only, by name from `PART_MATERIALS`. Each is a `useMaterialInstance` clone with the baked AO added before the kit compiles the exhibit; nothing else changes.

## Motion (one)

Driven only by `useExhibitClock()`; period 6 s. Each cycle rests 2.8 s; then the next ticket appears at y 0.52 (it grows in over 0.3 s, so it never pops) and descends onto the stack in 2.4 s (easeOutCubic); then the stack sinks one pitch in 0.8 s (easeInOutCubic) while the bottom ticket slips below the box top. Each ticket keeps its seeded yaw and offset for its whole life (seeded by its landing serial), so the stack never reshuffles. Instance matrices are written only while something moves, plus once per new rest. Both instanced meshes carry a fixed bounding sphere around the whole motion (`motionEnvelope`), so they are frustum-culled at other stops.

**Reduced-motion and `?test=1` pose:** 14 tickets stacked, no falling ticket (reduced motion pins clock 0; `?test=1` freezes it there). Hover adds nothing (the kit's light lift).

## Files

- `index.ts`: the eager manifest (id, title, lazy loader, budget, `motion: 'slow'`).
- `TicketSpindle.tsx`: the lazy component (default export, `ExhibitProps`).
- `spindle.ts`: measurements, part materials, seeded ticket jitter, the motion, its culling envelope and the matrix driver (pure, Node-tested).
- `spindle.test.ts`: heights, bounds through two cycles, the culling envelope, stamp placement, the constant count, continuity and the driver.
- `model.test.ts`: the exported model against the envelope, the triangle budget and the atlas sizes.
- `assets-src/blender/cfia.py`, `public/models/cfia/`: the Blender source and its output. The studies images in `public/exhibits/cfia/` come from `node scripts/experiments/capture-views.mjs <baseUrl> cfia`.
