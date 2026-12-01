// The desk wall photograph uses its own unlit material so the warm gallery lights preserve its colours.
import { useTexture } from '@react-three/drei';
import { SRGBColorSpace } from 'three';
import type { Layout } from '../rail/layout';
import { deskPortraitCenter, PORTRAIT_SIZE } from './trim';

export function Portrait({ layout }: { layout: Layout }) {
  const photograph = useTexture('/images/headshot-texture-512.webp', (texture) => {
    texture.colorSpace = SRGBColorSpace;
  });
  return (
    <mesh name="desk-portrait" position={deskPortraitCenter(layout)}>
      <planeGeometry args={PORTRAIT_SIZE} />
      <meshBasicMaterial map={photograph} toneMapped={false} />
    </mesh>
  );
}
