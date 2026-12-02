import { collectionOrder } from './Collection';

export const bays = collectionOrder.map((id, i) => ({
  id,
  x: i % 2 === 0 ? -2.3 : 2.3,
  z: -Math.floor(i / 2) * 4.6,
}));
export const backWall = bays[bays.length - 1]!.z - 3.9;

export function canStand(x: number, z: number) {
  return (
    Math.abs(x) < 3.85 &&
    z < 6.1 &&
    z > backWall + 0.5 &&
    bays.every((bay) => Math.abs(x - bay.x) > 1.1 || Math.abs(z - bay.z) > 1.1)
  );
}

export function viewingPose(index: number) {
  const bay = bays[index]!;
  const x = bay.x * 0.35;
  const z = bay.z + 2.05;
  return { x, z, yaw: Math.atan2(x - bay.x, z - bay.z), pitch: -0.12 };
}
