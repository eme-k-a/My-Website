// v1.3 pipeline: three's GLTFLoader is loaded on demand. A static import put it in the 3D engine
// chunk (13.6 KB gzip of the 350 KB budget) although only Blender parts use it, so it is a dynamic
// import here and lands in its own chunk, fetched the first time a Blender part mounts.
//
// `useGltf(url)` suspends until the file is parsed (React 19 `use` on a cached promise), so a
// Blender part behaves like the `useLoader` call it replaces: the exhibit's Suspense boundary
// waits, and every later mount of the same URL reads the cached result synchronously. Plain glTF
// only: no Draco, meshopt or KTX2 decoders (they need WebAssembly, which the self-only CSP blocks).
// `KHR_mesh_quantization` needs no decoder and three reads it natively.
//
// Quantized positions arrive normalized to [-1, 1] with the scale and offset on the mesh's node
// (scripts/experiments/optimize-models.sh), so code that takes a mesh's geometry without its node
// reads it through `sceneGeometry(mesh)`, which bakes the node transform into the positions.
import { use } from 'react';
import { BufferAttribute, BufferGeometry, Matrix3, Vector3, type Mesh } from 'three';
import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type { GLTF };

let loader: Promise<GLTFLoader> | null = null;
const cache = new Map<string, Promise<GLTF>>();

/** The one shared loader, imported the first time it is needed. */
function gltfLoader(): Promise<GLTFLoader> {
  loader ??= import('three/examples/jsm/loaders/GLTFLoader.js').then(
    ({ GLTFLoader }) => new GLTFLoader(),
  );
  return loader;
}

/**
 * The parsed glTF at `url`, one promise per URL for the page's lifetime. A failed load is dropped
 * from the cache, so a later mount retries instead of rethrowing the old error.
 */
export function loadGltf(url: string): Promise<GLTF> {
  let entry = cache.get(url);
  if (!entry) {
    entry = gltfLoader().then((l) => l.loadAsync(url));
    entry.catch(() => {
      if (cache.get(url) === entry) cache.delete(url);
    });
    cache.set(url, entry);
  }
  return entry;
}

/** Starts loading `url` ahead of the first mount (the loader chunk too). */
export function preloadGltf(url: string): void {
  void loadGltf(url).catch(() => {});
}

/** Suspends until the glTF at `url` is parsed; cached per URL. */
export function useGltf(url: string): GLTF {
  return use(loadGltf(url));
}

const baked = new WeakMap<Mesh, BufferGeometry>();

const EPSILON = 1e-9;

function isIdentity(m: readonly number[]): boolean {
  return m.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < EPSILON);
}

/** Whether the upper 3x3 of a column-major 4x4 is a positive multiple of the identity. */
function isUniformScale(m: readonly number[]): boolean {
  const off = [1, 2, 4, 6, 8, 9].every((i) => Math.abs(m[i]!) < EPSILON);
  const s = m[0]!;
  return off && s > 0 && Math.abs(m[5]! - s) < EPSILON * s && Math.abs(m[10]! - s) < EPSILON * s;
}

/**
 * The mesh's geometry in the glTF scene's space: the node transforms down to the mesh are baked
 * into a float copy of the positions (and of the normals when the transform rotates or scales
 * unevenly). Every other attribute and the index are shared with the loaded geometry, so
 * quantized normals and UVs stay quantized on the GPU. A mesh whose transform is the identity
 * returns its own geometry. Cached per mesh, so every mount reads the same geometry.
 */
export function sceneGeometry(mesh: Mesh): BufferGeometry {
  const hit = baked.get(mesh);
  if (hit) return hit;
  const source = mesh.geometry as BufferGeometry;
  mesh.updateWorldMatrix(true, false);
  const matrix = mesh.matrixWorld;
  const e = matrix.elements;
  let out = source;
  if (!isIdentity(e)) {
    out = new BufferGeometry();
    out.name = source.name;
    out.setIndex(source.index);
    for (const [name, attribute] of Object.entries(source.attributes)) {
      if (name !== 'position' && name !== 'normal') out.setAttribute(name, attribute);
    }
    for (const group of source.groups) out.addGroup(group.start, group.count, group.materialIndex);
    const v = new Vector3();
    const position = source.getAttribute('position');
    const positions = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i)
        .applyMatrix4(matrix)
        .toArray(positions, i * 3);
    }
    out.setAttribute('position', new BufferAttribute(positions, 3));
    const normal = source.getAttribute('normal');
    if (normal && isUniformScale(e)) out.setAttribute('normal', normal);
    else if (normal) {
      const normalMatrix = new Matrix3().getNormalMatrix(matrix);
      const normals = new Float32Array(normal.count * 3);
      for (let i = 0; i < normal.count; i++) {
        v.fromBufferAttribute(normal, i)
          .applyMatrix3(normalMatrix)
          .normalize()
          .toArray(normals, i * 3);
      }
      out.setAttribute('normal', new BufferAttribute(normals, 3));
    }
    out.computeBoundingBox();
    out.computeBoundingSphere();
  }
  baked.set(mesh, out);
  return out;
}
