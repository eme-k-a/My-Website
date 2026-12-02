import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { content } from '../content';
import { entryById, organizationOf } from '../content/selectors';
import { roomPath } from './rooms';
import { bays } from './walkLayout';
import { AddressTileControl } from '../overlay/AddressTileControl';
import './walk.css';

const Scene = lazy(() => import('./WalkScene'));
const moveKeys = new Set(['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown']);
class GalleryBoundary extends Component<
  { children: ReactNode; onLoss: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onLoss();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function GalleryWalk({ start, onClose }: { start: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const input = useRef({
    keys: new Set<string>(),
    lookX: 0,
    lookY: 0,
    jump: start >= 0 ? start : null,
    wake: (): void => {},
  });
  const readInput = useCallback(() => {
    const current = input.current;
    const sample = {
      keys: current.keys,
      lookX: current.lookX,
      lookY: current.lookY,
      jump: current.jump,
    };
    current.lookX = 0;
    current.lookY = 0;
    current.jump = null;
    return sample;
  }, []);
  const onWake = useCallback((wake: () => void) => {
    input.current.wake = wake;
  }, []);
  const [selected, setSelected] = useState(Math.max(0, start));
  const [failed, setFailed] = useState(false);
  const onLoss = useCallback(() => setFailed(true), []);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const bay = bays[selected]!;
  const entry = entryById(content, bay.id);
  useEffect(() => {
    const node = dialog.current!;
    const state = input.current;
    const clear = () => {
      state.keys.clear();
      drag.current = null;
    };
    const release = (e: KeyboardEvent) => state.keys.delete(e.key.toLowerCase());
    node.showModal();
    view.current?.focus();
    window.addEventListener('keyup', release);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      node.close();
      clear();
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
    };
  }, []);
  function jump(index: number) {
    input.current.jump = index;
    input.current.wake();
    setSelected(index);
  }
  function press(key: string) {
    input.current.keys.add(key);
    input.current.wake();
  }
  return (
    <dialog
      ref={dialog}
      className="walk-dialog"
      aria-label="Daylight sculpture hall"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header className="walk-head">
        <span>
          Engineering Museum <i>/</i> Sculpture hall
        </span>
        <button onClick={onClose}>
          Exit walk <span aria-hidden="true">×</span>
        </button>
      </header>
      {failed ? (
        <div className="walk-fallback">
          <h2>Explore the collection</h2>
          <p>
            The 3D hall is unavailable on this device. Each exhibit has its own room and object
            views.
          </p>
          <a href="/museum/#collection" onClick={onClose}>
            Browse all objects →
          </a>
        </div>
      ) : (
        <>
          <div
            ref={view}
            className="walk-view"
            tabIndex={0}
            role="group"
            aria-label="Gallery view. Move with W A S D or arrow keys. Drag to look around."
            onKeyDown={(e) => {
              const key = e.key.toLowerCase();
              if (moveKeys.has(key) && !e.ctrlKey && !e.altKey && !e.metaKey) {
                e.preventDefault();
                press(key);
              }
            }}
            onBlur={() => input.current.keys.clear()}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              e.currentTarget.focus();
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              const p = drag.current;
              if (!p || p.id !== e.pointerId) return;
              input.current.lookX += e.clientX - p.x;
              input.current.lookY += e.clientY - p.y;
              p.x = e.clientX;
              p.y = e.clientY;
              input.current.wake();
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          >
            <GalleryBoundary onLoss={onLoss}>
              <Suspense
                fallback={
                  <p className="walk-loading" role="status">
                    Opening the hall…
                  </p>
                }
              >
                <Scene
                  readInput={readInput}
                  onWake={onWake}
                  onSelect={setSelected}
                  onLoss={onLoss}
                />
              </Suspense>
            </GalleryBoundary>
          </div>
          <div className="walk-foot">
            <div className="walk-caption">
              <label htmlFor="walk-exhibit">Explore a plinth</label>
              <select
                id="walk-exhibit"
                value={selected}
                onChange={(e) => jump(Number(e.target.value))}
              >
                {bays.map((b, i) => (
                  <option key={b.id} value={i}>
                    {entryById(content, b.id).exhibit.title}
                  </option>
                ))}
              </select>
              <small>{organizationOf(entry)}</small>
            </div>
            <div className="walk-move">
              <small>Drag to look · Hold to walk</small>
              <div>
                {(
                  [
                    ['arrowleft', '↶', 'Turn left'],
                    ['w', '↑', 'Walk forward'],
                    ['s', '↓', 'Walk backward'],
                    ['arrowright', '↷', 'Turn right'],
                  ] as const
                ).map(([key, icon, label]) => (
                  <button
                    key={key}
                    aria-label={label}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      press(key);
                    }}
                    onLostPointerCapture={() => input.current.keys.delete(key)}
                    onKeyDown={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault();
                        press(key);
                      }
                    }}
                    onKeyUp={() => input.current.keys.delete(key)}
                    onBlur={() => input.current.keys.delete(key)}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </div>
            <div className="walk-actions">
              {bay.id === 'nsbe-mun' && <AddressTileControl />}
              <a href={roomPath(bay.id) + '?from=walk'}>
                Inspect object <span aria-hidden="true">↗︎</span>
              </a>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}
