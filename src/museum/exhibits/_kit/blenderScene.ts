// v1.3 experiment: a whole exhibit object modelled in Blender (assets-src/blender/<name>.py) and
// served from public/models/<folder>/. One .glb holds every part as a named node (geometry,
// normals and UVs only, no materials) and one baked ambient occlusion atlas covers all of them,
// so the exhibit adds a single texture: 1024 px on the high tier, 512 px otherwise. The caller
// picks a shared library material for each part by name and adds the AO returned here.
// Plain glTF only: Draco, meshopt and KTX2 need WebAssembly, which the self-only CSP blocks.
// The .glb loads through ./gltf (the lazy, cached loader, kept out of the 3D engine chunk), and
// every part's geometry is read through sceneGeometry, so a quantized model (its scale and offset
// on the node, scripts/experiments/optimize-models.sh) draws exactly like the Blender export.
import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Mesh,
  NoColorSpace,
  TextureLoader,
  type BufferGeometry,
  type Object3D,
  type Texture,
} from 'three';
import { sceneGeometry, useGltf } from './gltf';
import type { QualityTier } from './types';

export interface BlenderScene {
  /** Every node of the .glb by its Blender object name. */
  nodes: Readonly<Record<string, Object3D>>;
  /** The geometry of every mesh node by node name, in the glTF scene's frame (node transforms baked). */
  geometry: Readonly<Record<string, BufferGeometry>>;
  /** The shared AO atlas for the tier, configured for glTF UVs and the atlas UV set. */
  aoMap: Texture;
}

/** Texture size of the baked AO per quality tier. */
export function aoSize(tier: QualityTier): 512 | 1024 {
  return tier === 'high' ? 1024 : 512;
}

/** Nodes and mesh geometry of a loaded glTF scene, by name (the first node wins a repeated name). */
export function collectNodes(root: Object3D): Pick<BlenderScene, 'nodes' | 'geometry'> {
  const nodes: Record<string, Object3D> = {};
  const geometry: Record<string, BufferGeometry> = {};
  root.traverse((object) => {
    if (!object.name || object.name in nodes) return;
    nodes[object.name] = object;
    if (object instanceof Mesh) geometry[object.name] = sceneGeometry(object);
  });
  return { nodes, geometry };
}

/** Parses a .glb already in memory (Node tests and tools; no textures are read). */
export async function parseBlenderScene(
  glb: ArrayBuffer,
): Promise<Pick<BlenderScene, 'nodes' | 'geometry'>> {
  // A dynamic import, like ./gltf, so the loader never joins the 3D engine chunk.
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().parseAsync(glb, '');
  return collectNodes(gltf.scene);
}

/**
 * The UV set the AO atlas uses: TEXCOORD_1 (three's `uv1`) when every mesh has one, so a part can
 * keep TEXCOORD_0 for a surface map such as the walnut grain; TEXCOORD_0 otherwise.
 */
export function aoChannel(geometry: Readonly<Record<string, BufferGeometry>>): 0 | 1 {
  const all = Object.values(geometry);
  return all.length > 0 && all.every((g) => g.getAttribute('uv1') !== undefined) ? 1 : 0;
}

/** `/models/<folder>/<name>.glb`, its named nodes and geometry, and its AO atlas for the tier. */
export function useBlenderScene(folder: string, name: string, tier: QualityTier): BlenderScene {
  const gltf = useGltf(`/models/${folder}/${name}.glb`);
  const loaded = useLoader(TextureLoader, `/models/${folder}/${name}-ao-${aoSize(tier)}.webp`);
  const parts = useMemo(() => {
    const found = collectNodes(gltf.scene);
    if (Object.keys(found.geometry).length === 0) throw new Error(`${name}.glb has no mesh`);
    return found;
  }, [gltf, name]);
  // One configured copy for every part (the loader's cached texture stays untouched); it shares
  // the image source, so the GPU upload is not duplicated. glTF UVs put the image origin at the
  // top left, so the texture is not flipped, and AO is data, not color.
  const aoMap = useMemo(() => {
    const texture = loaded.clone();
    texture.flipY = false;
    texture.colorSpace = NoColorSpace;
    texture.channel = aoChannel(parts.geometry);
    texture.needsUpdate = true;
    return texture;
  }, [loaded, parts]);
  useEffect(() => () => aoMap.dispose(), [aoMap]);
  return { nodes: parts.nodes, geometry: parts.geometry, aoMap };
}
