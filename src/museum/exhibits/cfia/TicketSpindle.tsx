// Exhibit No. 04, "The Ticket Spindle" (EXPERIENCE §4.4): paper tickets settle one by one onto a
// brass desk spindle on a walnut box, each with a blank graphite stamp in its corner. Shared
// library materials only, no lights, no text. One slow motion: every 6 s a ticket descends the
// spindle and the stack sinks one pitch into the box, so 14 tickets always show. Under reduced
// motion and ?test=1 the stack rests with no falling ticket. Measurements live in ./spindle.
// v1.3 Blender test: every part is modelled in assets-src/blender/cfia.py and loaded from
// public/models/cfia/ with one baked AO atlas; the motion is unchanged.
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { DynamicDrawUsage, type InstancedMesh } from 'three';
import { useBlenderScene, useExhibitClock, useMaterialInstance, type ExhibitProps } from '../_kit';
import { createSpindleDriver, motionEnvelope, PART_MATERIALS, TICKET_COUNT } from './spindle';

export default function TicketSpindle({ runtime }: ExhibitProps) {
  const model = useBlenderScene('cfia', 'cfia', runtime.tier);
  // Each part's library material by name, as its own instance so the baked AO can be added.
  const walnut = useMaterialInstance(PART_MATERIALS.box);
  const brass = useMaterialInstance(PART_MATERIALS.spindle);
  const paper = useMaterialInstance(PART_MATERIALS.ticket);
  const graphite = useMaterialInstance(PART_MATERIALS.stamp);
  const clock = useExhibitClock();
  const tickets = useRef<InstancedMesh>(null);
  const stamps = useRef<InstancedMesh>(null);
  const driver = useMemo(() => createSpindleDriver(), []);
  const reducedMotion = runtime.reducedMotion;

  // The AO is on every material before the kit compiles and reveals the exhibit.
  useLayoutEffect(() => {
    for (const material of [walnut, brass, paper, graphite]) {
      material.aoMap = model.aoMap;
      material.aoMapIntensity = 1;
      material.needsUpdate = true;
    }
  }, [walnut, brass, paper, graphite, model.aoMap]);

  // The first pose is in place before the kit compiles and reveals the exhibit.
  useLayoutEffect(() => {
    const t = tickets.current;
    const s = stamps.current;
    if (!t || !s) return;
    t.instanceMatrix.setUsage(DynamicDrawUsage);
    s.instanceMatrix.setUsage(DynamicDrawUsage);
    // Culled as one envelope at other stops (the Blender tickets are 6,300 triangles in all).
    t.boundingSphere = motionEnvelope();
    s.boundingSphere = motionEnvelope();
    driver.apply(t, s, clock.current, reducedMotion);
  }, [driver, clock, reducedMotion]);

  // Writes matrices only while a ticket falls or the stack sinks (and once per new rest).
  useFrame(() => {
    const t = tickets.current;
    const s = stamps.current;
    if (t && s) driver.apply(t, s, clock.current, reducedMotion);
  });

  return (
    <group name="ticket-spindle">
      <mesh name="box" geometry={model.geometry.box} material={walnut} />
      <mesh name="spindle" geometry={model.geometry.spindle} material={brass} />
      <instancedMesh
        ref={tickets}
        name="tickets"
        args={[model.geometry.ticket, paper, TICKET_COUNT]}
      />
      <instancedMesh
        ref={stamps}
        name="stamps"
        args={[model.geometry.stamp, graphite, TICKET_COUNT]}
      />
    </group>
  );
}
