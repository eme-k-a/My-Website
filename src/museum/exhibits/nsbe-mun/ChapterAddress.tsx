import { useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { SRGBColorSpace, TextureLoader, type Texture } from 'three';
import { DisplayFace, useChapterAddress, tileDepth, MergeStatic, type ExhibitProps } from '../_kit';

export default function ChapterAddress({ materials }: ExhibitProps) {
  const originals = useLoader(TextureLoader, [
    '/exhibits/nsbe-mun/homepage.jpg',
    '/exhibits/nsbe-mun/domain.png',
  ]);
  const [homepage, label] = useMemo(
    () =>
      originals.map((original) => {
        const texture = original.clone();
        texture.colorSpace = SRGBColorSpace;
        texture.needsUpdate = true;
        return texture;
      }),
    [originals],
  );
  return (
    <group position-y={0.026}>
      <MergeStatic name="address-housing">
        <mesh position={[0, 0.045, 0]} material={materials.ceramic}>
          <boxGeometry args={[0.56, 0.09, 0.27]} />
        </mesh>
        <mesh position={[0, 0.056, 0.136]} material={materials.ceramicGraphite}>
          <boxGeometry args={[0.24, 0.035, 0.004]} />
        </mesh>
        {[-0.058, -0.018, 0.022].map((z) => (
          <mesh key={z} position={[0, 0.264, z]} material={materials.frostedGlass}>
            <boxGeometry args={[0.52, 0.348, 0.009]} />
          </mesh>
        ))}
        <mesh position={[0, 0.264, 0.03]} material={materials.ceramicGraphite}>
          <boxGeometry args={[0.505, 0.326, 0.008]} />
        </mesh>
        <mesh position={[0, 0.26, -0.066]} material={materials.ceramicGraphite}>
          <boxGeometry args={[0.36, 0.2, 0.012]} />
        </mesh>
        {[-0.05, 0, 0.05].map((y) => (
          <mesh key={y} position={[0, 0.26 + y, -0.077]} material={materials.ceramic}>
            <boxGeometry args={[0.22, 0.013, 0.014]} />
          </mesh>
        ))}
        <group position={[-0.17, 0.26, -0.078]} rotation-y={0.6}>
          <mesh position-x={0.167} material={materials.ceramic}>
            <boxGeometry args={[0.334, 0.19, 0.012]} />
          </mesh>
          <mesh position={[0.3, 0, -0.014]} material={materials.ceramicGraphite}>
            <boxGeometry args={[0.015, 0.047, 0.022]} />
          </mesh>
        </group>
      </MergeStatic>
      <AddressDisplay materials={materials} homepage={homepage!} label={label!} />
    </group>
  );
}

function AddressDisplay({
  materials,
  homepage,
  label,
}: {
  materials: ExhibitProps['materials'];
  homepage: Texture;
  label: Texture;
}) {
  const insertion = useChapterAddress((state) => state.insertion);
  return (
    <>
      <group name="address-tile" position={[0, 0.057, tileDepth(insertion)]}>
        <mesh material={materials.ceramicGraphite}>
          <boxGeometry args={[0.213, 0.024, 0.14]} />
        </mesh>
        <DisplayFace position={[0, 0, 0.071]} width={0.202} height={0.022} map={label} />
      </group>
      <group name="address-illumination" visible={insertion === 1}>
        <DisplayFace position={[0, 0.264, 0.035]} width={0.49} height={0.30625} map={homepage} />
        {[-0.058, -0.018, 0.022].map((z) => (
          <mesh key={z} position={[0, 0.44, z]} material={materials.accentGlow}>
            <boxGeometry args={[0.52, 0.004, 0.009]} />
          </mesh>
        ))}
      </group>
    </>
  );
}
