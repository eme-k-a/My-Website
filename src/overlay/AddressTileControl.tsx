import { useEffect, useRef, useState } from 'react';
import { useChapterAddress } from './chapterAddress';

export function AddressTileControl({ className }: { className?: string }) {
  const inserted = useChapterAddress((state) => state.insertion === 1);
  const [busy, setBusy] = useState(false);
  const frame = useRef(0);
  useEffect(
    () => () => {
      if (!frame.current) return;
      cancelAnimationFrame(frame.current);
      const progress = useChapterAddress.getState().insertion;
      useChapterAddress.setState({ insertion: Math.round(progress) });
    },
    [],
  );
  function moveTile() {
    const from = inserted ? 1 : 0;
    const to = 1 - from;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      useChapterAddress.setState({ insertion: to });
      return;
    }
    setBusy(true);
    const start = performance.now();
    function step(now: number) {
      const t = Math.min(1, (now - start) / 650);
      useChapterAddress.setState({ insertion: from + (to - from) * t * t * (3 - 2 * t) });
      if (t < 1) frame.current = requestAnimationFrame(step);
      else {
        frame.current = 0;
        setBusy(false);
      }
    }
    frame.current = requestAnimationFrame(step);
  }
  return (
    <button className={className} type="button" disabled={busy} onClick={moveTile}>
      {inserted ? 'Remove address tile' : 'Insert address tile'}
    </button>
  );
}
