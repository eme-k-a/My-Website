// v1.3 Blender test: the exported model (public/models/cfia/, made by assets-src/blender/cfia.py)
// against the envelope in ./spindle, the slot and the declared budget. Parsed in Node through the
// kit's loader, so its node collection is checked on the real file.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Box3, type BufferGeometry } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { aoChannel, parseBlenderScene } from '../_kit/blenderScene';
import { MAX_EXHIBIT_TRIANGLES } from '../_kit/defineExhibit';
import manifest from './index';
import { BOX, BOX_TOP, PART_MATERIALS, STAMP, TICKET, TICKET_COUNT, TIP, ROD } from './spindle';

const MODELS = fileURLToPath(new URL('../../../../public/models/cfia/', import.meta.url));

function read(file: string): ArrayBuffer {
  const bytes = readFileSync(`${MODELS}${file}`);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** Width and height of a VP8X (extended) WebP, the format Blender writes. */
function webpSize(file: string): [number, number] {
  const b = readFileSync(`${MODELS}${file}`);
  expect(b.toString('ascii', 8, 16)).toBe('WEBPVP8X');
  return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
}

const triangles = (g: BufferGeometry) =>
  (g.index ? g.index.count : g.attributes.position!.count) / 3;
const bounds = (g: BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox ?? new Box3();
};

let geometry: Record<string, BufferGeometry>;

beforeAll(async () => {
  geometry = { ...(await parseBlenderScene(read('cfia.glb'))).geometry };
});

describe('cfia Blender model (v1.3)', () => {
  it('has one named mesh per part, each with normals and both UV sets', () => {
    expect(Object.keys(geometry).sort()).toEqual(Object.keys(PART_MATERIALS).sort());
    for (const [name, g] of Object.entries(geometry)) {
      for (const attribute of ['position', 'normal', 'uv', 'uv1']) {
        expect(g.getAttribute(attribute), `${name}.${attribute}`).toBeDefined();
      }
    }
    // The walnut grain keeps TEXCOORD_0; the AO atlas is on TEXCOORD_1 for every part.
    expect(aoChannel(geometry)).toBe(1);
  });

  it('draws within the declared triangle budget with every ticket and stamp', () => {
    const g = geometry;
    const total =
      triangles(g.box!) +
      triangles(g.spindle!) +
      TICKET_COUNT * (triangles(g.ticket!) + triangles(g.stamp!));
    expect(total).toBeLessThanOrEqual(manifest.budget.triangles);
    expect(manifest.budget.triangles).toBeLessThanOrEqual(MAX_EXHIBIT_TRIANGLES);
  });

  it('keeps the v1.2 envelope: the box, its flat top and the spindle height', () => {
    const box = bounds(geometry.box!);
    expect(box.min.toArray()).toEqual(
      [-BOX.size[0] / 2, BOX.center[1] - BOX.size[1] / 2, -BOX.size[2] / 2].map((v) =>
        expect.closeTo(v, 4),
      ),
    );
    expect(box.max.toArray()).toEqual(
      [BOX.size[0] / 2, BOX_TOP, BOX.size[2] / 2].map((v) => expect.closeTo(v, 4)),
    );
    const spindle = bounds(geometry.spindle!);
    expect(spindle.min.y).toBeCloseTo(BOX_TOP, 4);
    expect(spindle.max.y).toBeCloseTo(ROD.top + TIP.height, 4);
    // Only the rod rises through the stack: the disc stays under the lowest ticket.
    const p = geometry.spindle!.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      if (Math.hypot(p.getX(i), p.getZ(i)) > ROD.radius + 0.002) {
        expect(p.getY(i)).toBeLessThan(TICKET.base);
      }
    }
  });

  it('centers the instanced ticket and stamp on their own origins at the v1.2 sizes', () => {
    for (const [name, size] of [
      ['ticket', TICKET.size],
      ['stamp', STAMP.size],
    ] as const) {
      const b = bounds(geometry[name]!);
      for (let axis = 0; axis < 3; axis++) {
        expect(b.max.getComponent(axis), `${name} axis ${axis}`).toBeCloseTo(size[axis]! / 2, 4);
        expect(b.min.getComponent(axis), `${name} axis ${axis}`).toBeCloseTo(-size[axis]! / 2, 4);
      }
    }
  });

  it('ships one AO atlas per tier size, within the declared texture memory', () => {
    expect(webpSize('cfia-ao-1024.webp')).toEqual([1024, 1024]);
    expect(webpSize('cfia-ao-512.webp')).toEqual([512, 512]);
    // RGBA with mipmaps, the way StatsProbe counts it.
    const highMB = (1024 * 1024 * 4 * 4) / 3 / (1024 * 1024);
    expect(highMB).toBeLessThanOrEqual(manifest.budget.textureMB);
  });
});
