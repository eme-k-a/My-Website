import type { Texture } from 'three';

/** A self-illuminated plane that preserves the colors of the supplied artwork. */
export function DisplayFace({
  map,
  width,
  height,
  position,
}: {
  map: Texture;
  width: number;
  height: number;
  position: [number, number, number];
}) {
  return (
    <mesh position={position}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  );
}
