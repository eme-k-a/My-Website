import { useEffect, useRef, useState } from 'react';

type StudyId = 'klarup' | 'verafin';
type StudyModule = { mountStudy(root: ShadowRoot, selected: StudyId): () => void };

// Share the standalone study's sculpture, controls and animation in a scoped DOM tree.
export function StudyObject({ id }: { id: StudyId }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const root = node.shadowRoot ?? node.attachShadow({ mode: 'open' });
    const controller = new AbortController();
    let dispose: (() => void) | undefined;
    async function mount() {
      const path = '/studies/studio.js';
      const [response, module] = await Promise.all([
        fetch('/studies/', { signal: controller.signal }),
        import(/* @vite-ignore */ path) as Promise<StudyModule>,
      ]);
      if (!response.ok) return;
      const html = new DOMParser().parseFromString(await response.text(), 'text/html');
      const main = html.querySelector('main');
      if (!main || controller.signal.aborted) return;
      main.querySelector('noscript')?.remove();
      const sheet = document.createElement('link');
      sheet.rel = 'stylesheet';
      sheet.href = '/studies/studio.css';
      sheet.onload = () => {
        if (controller.signal.aborted) return;
        dispose = module.mountStudy(root, id);
        setReady(true);
      };
      root.replaceChildren(sheet, document.importNode(main, true));
    }
    void mount().catch(() => {
      /* The static study link and still remain available. */
    });
    return () => {
      controller.abort();
      dispose?.();
      root.replaceChildren();
    };
  }, [id]);

  return (
    <div>
      {!ready && (
        <a href={'/studies/#' + id}>
          <img
            src={'/studies/' + id + '.webp'}
            width="626"
            height="413"
            style={{ display: 'block', maxWidth: '100%', height: 'auto' }}
            alt={
              id === 'klarup'
                ? 'Open the interactive check-in disc'
                : 'Open the interactive report module'
            }
          />
        </a>
      )}
      <div
        ref={host}
        style={{ visibility: ready ? 'visible' : 'hidden', height: ready ? 'auto' : 0 }}
      />
    </div>
  );
}
