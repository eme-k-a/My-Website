import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { CHECK_IN_SECONDS, checkInAt } from './check-in.js';
import type { Mesh } from 'three';
import {
  MergeStatic,
  useBlenderPart,
  useExhibitClock,
  useMaterial,
  useMaterialInstance,
  type ExhibitProps,
} from '../_kit';

const sessions = Array.from({ length: 13 }, (_, i) => i);

export default function SessionDisc({ runtime }: ExhibitProps) {
  const glass = useMaterialInstance('frostedGlass');
  const graphite = useMaterial('ceramicGraphite');
  // v1.3 Blender test: the foot is a sculpted plinth with a cradle (assets-src/blender/klarup-foot.py).
  const foot = useBlenderPart('klarup', 'klarup-foot', runtime.tier);
  const footGraphite = useMaterialInstance('ceramicGraphite');
  const violet = useMaterialInstance('accentGlow');
  const mint = useMaterialInstance('accentGlow');
  const bridge = useMaterialInstance('accentGlow');
  const gap = useMaterialInstance('accentGlow');
  const dim = useMaterialInstance('accentGlow');
  const signal = useMaterialInstance('accentGlow');
  const later = useRef<(Mesh | null)[]>([]);
  const pulse = useRef<Mesh>(null);
  const clock = useExhibitClock();
  const start = useRef(0);
  useLayoutEffect(() => {
    if (runtime.active) start.current = clock.current;
  }, [clock, runtime.active]);
  useLayoutEffect(() => {
    bridge.setValues({
      color: '#c7ffe9',
      emissive: '#83ffcf',
      transparent: true,
      depthWrite: false,
    });
    gap.setValues({ color: '#e4d9ff', emissive: '#bea5ff', transparent: true, depthWrite: false });
    dim.setValues({ color: '#bea5ff', transparent: true, opacity: 0.08, depthWrite: false });
    signal.setValues({ color: '#ffffff', emissive: '#b5ffeb', emissiveIntensity: 1 });
    glass.setValues({ color: '#526d7c', opacity: 0.53 });
    violet.setValues({ color: '#bea5ff', emissive: '#9968ff', emissiveIntensity: 0.8 });
    mint.setValues({ color: '#75f5ce', emissive: '#45d4b2', emissiveIntensity: 0.8 });
    footGraphite.setValues({ aoMap: foot.aoMap, aoMapIntensity: 1 });
  }, [glass, violet, mint, bridge, gap, dim, signal, footGraphite, foot.aoMap]);
  useFrame(() => {
    if (!pulse.current) return;
    const seconds =
      runtime.active && runtime.motion ? (clock.current - start.current) % 6 : CHECK_IN_SECONDS;
    const { phase, travel, returned } = checkInAt(seconds);
    gap.setValues({ opacity: phase === 0 ? 1 : 0.65 });
    bridge.setValues({ opacity: phase === 1 ? 1 : 0.4 });
    pulse.current.visible = phase === 1;
    pulse.current.position.set(0.03, -0.049 + travel * 0.098, -0.028 + travel * 0.056);
    later.current.forEach((stroke, i) => {
      if (stroke) stroke.material = i < returned ? violet : dim;
    });
  });
  return (
    <group name="session-disc" rotation-y={-0.18}>
      <mesh name="klarup-foot" geometry={foot.geometry} material={footGraphite} />
      <group position-y={0.309}>
        <MergeStatic>
          <mesh material={glass} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.25, 0.25, 0.052, 64]} />
          </mesh>
          <mesh material={graphite}>
            <torusGeometry args={[0.25, 0.005, 6, 64]} />
          </mesh>
          {[violet, mint].map((material, row) =>
            sessions
              .filter((i) => row === 1 || i < 6)
              .map((i) => (
                <mesh
                  key={row + '-' + i}
                  material={material}
                  rotation-z={-0.19}
                  position={[
                    (i - 6) * 0.03,
                    (row ? -0.049 : 0.049) + 0.008 * Math.sin(i * 0.7),
                    row ? -0.028 : 0.028,
                  ]}
                >
                  <boxGeometry args={[0.012, 0.027 + i * 0.001, 0.006]} />
                </mesh>
              )),
          )}
          {[-0.018, 0, 0.018].map((offset) => (
            <mesh key={offset} material={gap} position={[0.03 + offset, 0.049, 0.032]}>
              <sphereGeometry args={[0.004, 8, 6]} />
            </mesh>
          ))}
          <mesh material={bridge} position-x={0.03} rotation-x={Math.atan2(0.056, 0.098)}>
            <cylinderGeometry args={[0.0025, 0.0025, Math.hypot(0.056, 0.098), 8]} />
          </mesh>
        </MergeStatic>
        {sessions.slice(9).map((i) => (
          <mesh
            key={i}
            name={`return-session-${i - 8}`}
            ref={(mesh) => {
              later.current[i - 9] = mesh;
            }}
            material={violet}
            rotation-z={-0.19}
            position={[(i - 6) * 0.03, 0.049 + 0.008 * Math.sin(i * 0.7), 0.028]}
          >
            <boxGeometry args={[0.012, 0.027 + i * 0.001, 0.006]} />
          </mesh>
        ))}
        <mesh name="check-in-pulse" ref={pulse} material={signal} visible={false}>
          <sphereGeometry args={[0.012, 10, 8]} />
        </mesh>
      </group>
    </group>
  );
}
