import { Suspense, use, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Object3D, PMREMGenerator, type WebGLRenderer, type Scene } from 'three';
import { content } from '../content';
import { entryById } from '../content/selectors';
import { loadExhibit } from '../museum/exhibits/_kit/ExhibitFrame';
import { registry } from '../museum/exhibits/_kit/registry';
import { ExhibitRuntimeContext } from '../museum/exhibits/_kit/runtime';
import { computeLayout } from '../museum/rail/layout';
import { MaterialsProvider, useMaterialLibrary } from '../museum/materials';
import { bays, canStand, viewingPose } from './walkLayout';
import { WalkArchitecture, Plinth } from './WalkArchitecture';

const slots = computeLayout(content, new Date(__BUILD_DATE__)).slots;
const runtime = {
  tier: 'medium',
  reducedMotion: true,
  motion: false,
  active: false,
  hovered: false,
  open: false,
} as const;
type Props = {
  readInput: () => { keys: Set<string>; lookX: number; lookY: number; jump: number | null };
  onWake: (wake: () => void) => void;
  onSelect: (index: number) => void;
  onLoss: () => void;
};
function Sculpture({ index }: { index: number }) {
  const { id } = bays[index]!;
  const loaded = use(loadExhibit(registry.get(id)!));
  const materials = useMaterialLibrary();
  if ('error' in loaded) throw loaded.error;
  const { Exhibit } = loaded;
  const slot = slots.find((s) => s.id === id)!;
  return (
    <Exhibit slot={slot} runtime={runtime} entry={entryById(content, id)} materials={materials} />
  );
}

function Controls({ readInput, onWake, onSelect, onLoss }: Props) {
  const { camera, invalidate, gl } = useThree();
  const pose = useRef({ x: 0, z: 5.8, yaw: 0, pitch: -0.055 });
  const selected = useRef(-1);
  useLayoutEffect(() => {
    onWake(invalidate);
    gl.domElement.addEventListener('webglcontextlost', onLoss);
    invalidate();
    return () => {
      onWake(() => {});
      gl.domElement.removeEventListener('webglcontextlost', onLoss);
    };
  }, [onWake, onLoss, gl, invalidate]);
  useFrame((_, delta) => {
    const state = readInput(),
      p = pose.current;
    if (state.jump !== null) {
      Object.assign(p, viewingPose(state.jump));
    }
    p.yaw -= state.lookX * 0.005;
    p.pitch = Math.max(-0.75, Math.min(0.75, p.pitch - state.lookY * 0.004));
    const down = (...names: string[]) => Number(names.some((k) => state.keys.has(k)));
    const dt = Math.min(delta, 0.045);
    p.yaw += (down('arrowleft') - down('arrowright')) * dt * 1.45;
    const forward = down('w', 'arrowup') - down('s', 'arrowdown');
    const strafe = down('d') - down('a');
    const distance = (dt * 2.65) / Math.max(1, Math.hypot(forward, strafe));
    const x = p.x + distance * (-Math.sin(p.yaw) * forward + Math.cos(p.yaw) * strafe);
    if (canStand(x, p.z)) p.x = x;
    const z = p.z + distance * (-Math.cos(p.yaw) * forward - Math.sin(p.yaw) * strafe);
    if (canStand(p.x, z)) p.z = z;
    camera.position.set(p.x, 1.64, p.z);
    camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    let best = 0,
      bestScore = Infinity;
    bays.forEach((bay, i) => {
      const dx = bay.x - p.x,
        dz = bay.z - p.z,
        dist = Math.hypot(dx, dz);
      const score =
        dist + 1.6 * (1 + (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / Math.max(0.01, dist));
      if (score < bestScore) {
        best = i;
        bestScore = score;
      }
    });
    if (best !== selected.current) {
      selected.current = best;
      onSelect(best);
    }
    if (state.keys.size) invalidate();
  });
  return null;
}

function lightStudio(gl: WebGLRenderer, scene: Scene, invalidate: () => void) {
  const studio = new RoomEnvironment();
  const pmrem = new PMREMGenerator(gl);
  const target = pmrem.fromScene(studio, 0.04);
  scene.environment = target.texture;
  scene.environmentIntensity = 0.65;
  invalidate();
  studio.dispose();
  pmrem.dispose();
  return () => {
    scene.environment = null;
    target.dispose();
  };
}
function Reflections() {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => lightStudio(gl, scene, invalidate), [gl, scene, invalidate]);
  return null;
}

export default function WalkScene(props: Props) {
  const lightTarget = useMemo(() => new Object3D(), []);
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.5]}
      shadows
      camera={{ fov: 64, near: 0.08, far: 70 }}
      gl={{ antialias: true, alpha: false }}
    >
      <color attach="background" args={['#e1d6c3']} />
      <fog attach="fog" args={['#e7daca', 15, 46]} />
      <hemisphereLight args={['#fff6dd', '#77644c', 0.95]} />
      <primitive object={lightTarget} position={[0, 0, -9]} />
      <directionalLight
        position={[12, 7, -3]}
        target={lightTarget}
        intensity={2.55}
        color="#fff1ce"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-19}
        shadow-camera-right={19}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.0005}
      />
      <Reflections />
      <Controls {...props} />
      <WalkArchitecture />
      <MaterialsProvider>
        <ExhibitRuntimeContext.Provider value={runtime}>
          {bays.map((bay, i) => (
            <group key={bay.id} position={[bay.x, 0, bay.z]} rotation-y={bay.x < 0 ? 0.48 : -0.48}>
              <Plinth title={entryById(content, bay.id).exhibit.title} wide={bay.id === 'mun'} />
              <group
                position-y={bay.id === 'certifications' ? 1.52 : 1}
                scale={bay.id === 'mun' ? 1.2 : 1.65}
              >
                <Suspense fallback={null}>
                  <Sculpture index={i} />
                </Suspense>
              </group>
            </group>
          ))}
        </ExhibitRuntimeContext.Provider>
      </MaterialsProvider>
    </Canvas>
  );
}
