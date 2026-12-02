// The gallery inspector takes a shared renderer and a mounted model. This room supplies
// just those two resources on demand; the rail, hallway, and other sculptures never mount.
import { use, Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import type { Group } from 'three';
import { content } from '../content';
import { entryById } from '../content/selectors';
import { loadExhibit } from '../museum/exhibits/_kit/ExhibitFrame';
import { registry } from '../museum/exhibits/_kit/registry';
import { ExhibitRuntimeContext } from '../museum/exhibits/_kit/runtime';
import type { ExhibitRuntime } from '../museum/exhibits/_kit/types';
import { MaterialsProvider, useMaterialLibrary } from '../museum/materials';
import { computeLayout } from '../museum/rail/layout';
import { startInspection } from '../museum/inspection';
import { useInspection, type Inspectable } from '../overlay/inspection';
import ObjectInspector from '../overlay/ObjectInspector';

const runtime: ExhibitRuntime = {
  tier: 'medium',
  reducedMotion: true,
  motion: false,
  active: true,
  hovered: false,
  open: true,
};

function Sculpture({ id, onLoss }: { id: Inspectable; onLoss: () => void }) {
  const gl = useThree((s) => s.gl);
  const materials = useMaterialLibrary();
  const group = useRef<Group>(null);
  const slot = useMemo(
    () => computeLayout(content, new Date(__BUILD_DATE__)).slots.find((s) => s.id === id)!,
    [id],
  );
  const loaded = use(loadExhibit(registry.get(id)!));
  useEffect(() => {
    const model = group.current;
    if (!model) return;
    const start = async (canvas: HTMLCanvasElement) => startInspection(gl, model, canvas);
    useInspection.setState((s) => ({ starts: { ...s.starts, [id]: start } }));
    gl.domElement.addEventListener('webglcontextlost', onLoss);
    return () => {
      gl.domElement.removeEventListener('webglcontextlost', onLoss);
      useInspection.setState((s) =>
        s.starts[id] === start ? { starts: { ...s.starts, [id]: undefined } } : s,
      );
    };
  }, [id, gl, onLoss]);
  if ('error' in loaded) throw loaded.error;
  const { Exhibit } = loaded;
  return (
    <ExhibitRuntimeContext.Provider value={runtime}>
      <group ref={group}>
        <Exhibit
          entry={entryById(content, id)}
          slot={slot}
          runtime={runtime}
          materials={materials}
        />
      </group>
    </ExhibitRuntimeContext.Provider>
  );
}

export default function RoomInspector({ id, onLoss }: { id: Inspectable; onLoss: () => void }) {
  return (
    <>
      <div className="room-render-source" aria-hidden="true">
        <Canvas dpr={1} frameloop="demand">
          <MaterialsProvider>
            <Suspense fallback={null}>
              <Sculpture id={id} onLoss={onLoss} />
            </Suspense>
          </MaterialsProvider>
        </Canvas>
      </div>
      <ObjectInspector key={id} id={id} />
    </>
  );
}
