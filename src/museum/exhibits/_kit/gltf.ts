// v1.3 pipeline: three's GLTFLoader is loaded on demand. A static import put it in the 3D engine
// chunk (13.6 KB gzip of the 350 KB budget) although only Blender parts use it, so it is a dynamic
// import here and lands in its own chunk, fetched the first time a Blender part mounts.
//
// `useGltf(url)` suspends until the file is parsed (React 19 `use` on a cached promise), so a
// Blender part behaves like the `useLoader` call it replaces: the exhibit's Suspense boundary
// waits, and every later mount of the same URL reads the cached result synchronously. Plain glTF
// only: no Draco, meshopt or KTX2 decoders (they need WebAssembly, which the self-only CSP blocks).
// `KHR_mesh_quantization` needs no decoder and three reads it natively.
import { use } from 'react';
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
