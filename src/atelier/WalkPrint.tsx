import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';

export function WalkPrint({
  title,
  subtitle,
  width,
  position,
}: {
  title: string;
  subtitle?: string;
  width: number;
  position: [number, number, number];
}) {
  const texture = useMemo(() => {
    const paper = document.createElement('canvas');
    paper.width = 960;
    paper.height = 240;
    const ctx = paper.getContext('2d')!;
    ctx.fillStyle = subtitle ? '#345247' : '#eee6d7';
    ctx.fillRect(0, 0, 960, 240);
    ctx.fillStyle = subtitle ? '#f2eada' : '#31362c';
    ctx.font = '60px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 480, subtitle ? 90 : 120, 890);
    if (subtitle) {
      ctx.font = '28px sans-serif';
      ctx.fillText(subtitle, 480, 176, 880);
    }
    const result = new CanvasTexture(paper);
    result.colorSpace = SRGBColorSpace;
    return result;
  }, [title, subtitle]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={position}>
      <planeGeometry args={[width, width / 4]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}
