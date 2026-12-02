import { useEffect, useMemo } from 'react';
import { WalkPrint } from './WalkPrint';
import { CanvasTexture, RepeatWrapping, Shape, SRGBColorSpace } from 'three';
import { backWall, bays } from './walkLayout';

type Point = [number, number, number];
function Stone({
  position,
  size,
  color,
  shadow = true,
}: {
  position: Point;
  size: Point;
  color: string;
  shadow?: boolean;
}) {
  return (
    <mesh position={position} receiveShadow castShadow={shadow}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.86} />
    </mesh>
  );
}

function LimestoneFloor({ length, center }: { length: number; center: number }) {
  const surface = useMemo(() => {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 384;
    const ctx = tile.getContext('2d')!;
    const pixels = ctx.createImageData(tile.width, tile.height);
    let seed = 17;
    for (let y = 0; y < tile.height; y++) {
      for (let x = 0; x < tile.width; x++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        const grain = (seed / 4294967296 - 0.5) * 14 + 2 * Math.sin(y * 0.09 + Math.sin(x * 0.023));
        const offset = (y * tile.width + x) * 4;
        pixels.data[offset] = 197 + grain;
        pixels.data[offset + 1] = 185 + grain;
        pixels.data[offset + 2] = 165 + grain;
        pixels.data[offset + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    ctx.strokeStyle = 'rgba(79,67,51,.25)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(0, 0, tile.width, tile.height);
    const texture = new CanvasTexture(tile);
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(6, length / 1.5);
    return texture;
  }, [length]);
  useEffect(() => () => surface.dispose(), [surface]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.005, center]} receiveShadow>
      <planeGeometry args={[9.15, length]} />
      <meshStandardMaterial map={surface} roughness={0.79} />
    </mesh>
  );
}

// One curved opening spans the aisle at each pair of plinths.
export function WalkArchitecture() {
  const arch = useMemo(() => {
    const profile = new Shape();
    profile.moveTo(-4.45, 0);
    profile.lineTo(-3.98, 0);
    profile.lineTo(-3.98, 2.8);
    profile.absellipse(0, 2.8, 3.98, 1.58, Math.PI, 0, true, 0);
    profile.lineTo(3.98, 0);
    profile.lineTo(4.45, 0);
    profile.lineTo(4.45, 4.95);
    profile.lineTo(-4.45, 4.95);
    profile.closePath();
    return profile;
  }, []);
  const length = 7 - backWall;
  const center = 7 - length / 2;
  return (
    <group>
      <LimestoneFloor length={length} center={center} />
      <Stone position={[0, 2.45, backWall]} size={[9.1, 4.95, 0.18]} color="#48685f" />
      <WalkPrint
        title="The Engineering Museum"
        subtitle="Emeka Nduka-Nwagbo"
        position={[0, 2.4, backWall + 0.1]}
        width={5}
      />
      <Stone position={[0, 2.45, 7]} size={[9.1, 4.95, 0.18]} color="#a8b7aa" />
      <Stone position={[0, 4.98, center]} size={[9.15, 0.13, length]} color="#e0d5c3" />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Stone
            position={[side * 4.48, 2.5, center]}
            size={[0.16, 5, length]}
            shadow={false}
            color="#dcccb4"
          />
          <Stone
            position={[side * 4.36, 0.38, center]}
            size={[0.18, 0.76, length]}
            color="#9d9280"
          />
          <Stone
            position={[side * 1.03, 0.001, center]}
            size={[0.022, 0.008, length]}
            color="#82735e"
          />
        </group>
      ))}
      {bays
        .filter((_, i) => i % 2 === 0)
        .map((bay) => (
          <group key={bay.id} position-z={bay.z}>
            <mesh position-z={2.26} castShadow receiveShadow>
              <extrudeGeometry
                args={[arch, { depth: 0.32, bevelEnabled: false, curveSegments: 24 }]}
              />
              <meshStandardMaterial color="#dbcbb4" roughness={0.88} />
            </mesh>
            <Stone position={[0, 0.001, 2.3]} size={[8.84, 0.008, 0.014]} color="#988875" />
            {[-1, 1].map((side) => (
              <group key={side}>
                <Stone position={[side * 4.4, 0.8, 0]} size={[0.14, 1.6, 4.6]} color="#c8b9a4" />
                <Stone position={[side * 4.4, 4.55, 0]} size={[0.14, 0.94, 4.6]} color="#c8b9a4" />
                <Stone
                  position={[side * 4.4, 2.8, 2.04]}
                  size={[0.14, 2.5, 0.95]}
                  color="#c8b9a4"
                />
                <mesh position={[side * 4.37, 2.85, 0]} rotation-y={(side * -Math.PI) / 2}>
                  <planeGeometry args={[3.08, 2.44]} />
                  <meshBasicMaterial color={side === 1 ? '#ffefd0' : '#d6e6dc'} />
                </mesh>
                {[-1.54, -0.51, 0.51, 1.54].map((z) => (
                  <Stone
                    key={z}
                    position={[side * 4.32, 2.85, z]}
                    size={[0.11, 2.53, 0.054]}
                    color="#af9a7f"
                  />
                ))}
                <Stone
                  position={[side * 4.32, 3.28, 0]}
                  size={[0.11, 0.055, 3.11]}
                  color="#af9a7f"
                />
                <Stone position={[side * 4.26, 1.6, 0]} size={[0.28, 0.12, 3.25]} color="#b7a48a" />
              </group>
            ))}
          </group>
        ))}
    </group>
  );
}

export function Plinth({ wide, title }: { wide: boolean; title: string }) {
  const width = wide ? 1.76 : 1.48;
  return (
    <group>
      <WalkPrint title={title} position={[0, 0.74, 0.622]} width={0.83} />
      <Stone position={[0, 0.07, 0]} size={[width - 0.16, 0.14, 1.08]} color="#4f524a" />
      <Stone position={[0, 0.53, 0]} size={[width, 0.81, 1.24]} color="#b3a18a" />
      <Stone position={[0, 0.96, 0]} size={[width + 0.04, 0.07, 1.28]} color="#e6dbca" />
    </group>
  );
}
