import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  Quaternion,
  Vector3,
  type BufferAttribute as Attribute,
} from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const loadAsync = vi.fn<(url: string) => Promise<unknown>>();
const constructed = vi.fn();

vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    constructor() {
      constructed();
    }
    loadAsync = loadAsync;
  },
}));

async function freshModule() {
  vi.resetModules();
  return import('./gltf');
}

describe('useGltf cache (v1.3 pipeline)', () => {
  beforeEach(() => {
    loadAsync.mockReset();
    constructed.mockReset();
  });

  it('creates one loader and loads each URL once', async () => {
    const { loadGltf } = await freshModule();
    loadAsync.mockImplementation((url) => Promise.resolve({ url }));
    const a = loadGltf('/models/a.glb');
    const again = loadGltf('/models/a.glb');
    const b = loadGltf('/models/b.glb');
    expect(again).toBe(a);
    await expect(a).resolves.toEqual({ url: '/models/a.glb' });
    await expect(b).resolves.toEqual({ url: '/models/b.glb' });
    expect(constructed).toHaveBeenCalledTimes(1);
    expect(loadAsync).toHaveBeenCalledTimes(2);
  });

  it('drops a failed load so the next mount retries', async () => {
    const { loadGltf } = await freshModule();
    loadAsync.mockRejectedValueOnce(new Error('404'));
    const failed = loadGltf('/models/missing.glb');
    await expect(failed).rejects.toThrow('404');
    loadAsync.mockResolvedValueOnce({ ok: true });
    const retry = loadGltf('/models/missing.glb');
    expect(retry).not.toBe(failed);
    await expect(retry).resolves.toEqual({ ok: true });
  });

  it('preloading starts the load without an unhandled rejection', async () => {
    const { loadGltf, preloadGltf } = await freshModule();
    loadAsync.mockResolvedValue({ pre: true });
    preloadGltf('/models/p.glb');
    await expect(loadGltf('/models/p.glb')).resolves.toEqual({ pre: true });
    expect(loadAsync).toHaveBeenCalledTimes(1);
  });
});

/** A quantized-style triangle: Int16 normalized positions in [-1, 1], Int8 normals, Uint16 UVs. */
function quantizedMesh() {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Int16Array([-32767, 0, 0, 32767, 0, 0, 0, 32767, 0]), 3, true),
  );
  geometry.setAttribute(
    'normal',
    new BufferAttribute(new Int8Array([0, 0, 127, 0, 0, 127, 0, 0, 127]), 3, true),
  );
  geometry.setAttribute(
    'uv',
    new BufferAttribute(new Uint16Array([0, 0, 65535, 0, 0, 65535]), 2, true),
  );
  geometry.setIndex([0, 1, 2]);
  const mesh = new Mesh(geometry);
  const parent = new Group();
  parent.add(mesh);
  return { geometry, mesh, parent };
}

const point = (a: Attribute, i: number) => new Vector3().fromBufferAttribute(a, i);

describe('sceneGeometry (v1.3 pipeline)', () => {
  it('returns the loaded geometry when the transform is the identity', async () => {
    const { sceneGeometry } = await freshModule();
    const { geometry, mesh } = quantizedMesh();
    expect(sceneGeometry(mesh)).toBe(geometry);
  });

  it('bakes a uniform node scale and offset into float positions and shares the rest', async () => {
    const { sceneGeometry } = await freshModule();
    const { geometry, mesh, parent } = quantizedMesh();
    mesh.scale.setScalar(0.25);
    mesh.position.set(0, 0.05, 0);
    parent.position.set(1, 0, 0);
    const baked = sceneGeometry(mesh);
    expect(baked).not.toBe(geometry);
    expect(sceneGeometry(mesh)).toBe(baked);
    const position = baked.getAttribute('position') as Attribute;
    expect(position.array).toBeInstanceOf(Float32Array);
    expect(
      point(position, 0)
        .toArray()
        .map((n) => +n.toFixed(4)),
    ).toEqual([0.75, 0.05, 0]);
    expect(
      point(position, 1)
        .toArray()
        .map((n) => +n.toFixed(4)),
    ).toEqual([1.25, 0.05, 0]);
    expect(
      point(position, 2)
        .toArray()
        .map((n) => +n.toFixed(4)),
    ).toEqual([1, 0.3, 0]);
    expect(baked.getAttribute('normal')).toBe(geometry.getAttribute('normal'));
    expect(baked.getAttribute('uv')).toBe(geometry.getAttribute('uv'));
    expect(baked.index).toBe(geometry.index);
    expect(baked.boundingBox?.max.x).toBeCloseTo(1.25, 4);
  });

  it('rotates the normals when the node rotates', async () => {
    const { sceneGeometry } = await freshModule();
    const { mesh } = quantizedMesh();
    mesh.quaternion.copy(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2));
    const normal = sceneGeometry(mesh).getAttribute('normal') as Attribute;
    expect(normal.array).toBeInstanceOf(Float32Array);
    const n = point(normal, 0);
    expect(n.y).toBeCloseTo(1, 5);
    expect(n.z).toBeCloseTo(0, 5);
  });
});
