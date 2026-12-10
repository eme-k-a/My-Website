// v1.3 experiment: static parts modelled in Blender (assets-src/blender/*.py) and served from
// public/models/<exhibit>/. Only plain glTF is used, with no Draco, meshopt or KTX2 extensions,
// because their decoders need WebAssembly and the self-only CSP has no 'wasm-unsafe-eval'.
// The .glb carries geometry, normals and UVs only. The look still comes from the shared
// material library: the caller clones a library material and adds the baked ambient occlusion
// returned here, 1024 px on the high tier and 512 px otherwise. The .glb comes through `useGltf`
// (./gltf), which loads three's GLTFLoader lazily so it stays out of the 3D engine chunk.
import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Mesh, NoColorSpace, TextureLoader, type BufferGeometry, type Texture } from 'three';
import { sceneGeometry, useGltf } from './gltf';
import type { QualityTier } from './types';

export interface BlenderPart {
  geometry: BufferGeometry;
  aoMap: Texture;
}

/** The first mesh of `/models/<folder>/<name>.glb` and its baked AO texture for the tier. */
export function useBlenderPart(folder: string, name: string, tier: QualityTier): BlenderPart {
  const gltf = useGltf(`/models/${folder}/${name}.glb`);
  const size = tier === 'high' ? 1024 : 512;
  const loaded = useLoader(TextureLoader, `/models/${folder}/${name}-ao-${size}.webp`);
  const geometry = useMemo(() => {
    let found: Mesh | null = null;
    gltf.scene.traverse((object) => {
      if (!found && object instanceof Mesh) found = object;
    });
    if (!found) throw new Error(`${name}.glb has no mesh`);
    // Quantized files keep their scale on the node; the part is drawn without it.
    return sceneGeometry(found);
  }, [gltf, name]);
  // A configured copy (the loader's cached texture stays untouched); it shares the image source,
  // so the GPU upload is not duplicated. glTF UVs put the image origin at the top left, so the
  // texture is not flipped, and AO is data, not color.
  const aoMap = useMemo(() => {
    const texture = loaded.clone();
    texture.flipY = false;
    texture.colorSpace = NoColorSpace;
    texture.needsUpdate = true;
    return texture;
  }, [loaded]);
  useEffect(() => () => aoMap.dispose(), [aoMap]);
  return { geometry, aoMap };
}
