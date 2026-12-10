// v1.3 pipeline: reads .glb files with three's GLTFLoader alone (no DRACOLoader, no meshopt
// decoder, no KTX2Loader registered), the same loader src/museum/exhibits/_kit/gltf.ts uses in
// the browser, and prints what the runtime gets: extensions, each mesh's node path, attribute
// types and its scene-space bounding box. A file that needs a decoder fails to parse here.
// Usage: node scripts/experiments/check-glb.mjs <file.glb> [more.glb ...]
import { readFile } from 'node:fs/promises';
import { Box3, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
let failed = false;
for (const file of process.argv.slice(2)) {
  const bytes = await readFile(file);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  try {
    const gltf = await loader.parseAsync(buffer, '');
    const json = gltf.parser.json;
    gltf.scene.updateMatrixWorld(true);
    const meshes = [];
    gltf.scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const g = object.geometry;
      const attrs = Object.entries(g.attributes).map(
        ([name, a]) => `${name}:${a.array.constructor.name}${a.normalized ? '(norm)' : ''}`,
      );
      const local = new Box3().setFromBufferAttribute(g.attributes.position);
      const world = new Box3().setFromObject(object);
      const fmt = (b) =>
        `[${b.min.toArray().map((n) => n.toFixed(4))}]..[${b.max.toArray().map((n) => n.toFixed(4))}]`;
      meshes.push({
        name: object.name,
        triangles: (g.index ? g.index.count : g.attributes.position.count) / 3,
        attributes: attrs.join(' '),
        nodeMatrixIdentity: object.matrixWorld.equals(object.matrixWorld.clone().identity()),
        geometryBox: fmt(local),
        sceneBox: fmt(world),
      });
    });
    console.log(
      JSON.stringify(
        {
          file,
          bytes: bytes.byteLength,
          extensionsRequired: json.extensionsRequired ?? [],
          meshes,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    failed = true;
    console.error(`${file}: ${error instanceof Error ? error.message : error}`);
  }
}
process.exit(failed ? 1 : 0);
