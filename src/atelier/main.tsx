import { createRoot, hydrateRoot } from 'react-dom/client';
import { useChapterAddress } from '../overlay/chapterAddress';
import { Atelier } from './Atelier';

import { ExhibitRoom } from './ExhibitRoom';
import { roomAt } from './rooms';

// Exhibit rooms are separate documents. Carry a fully seated tile through this tab's visit.
try {
  const key = 'atelier:chapter-address';
  if (sessionStorage.getItem(key) === 'inserted') useChapterAddress.setState({ insertion: 1 });
  useChapterAddress.subscribe(({ insertion }) => {
    try {
      if (insertion === 1) sessionStorage.setItem(key, 'inserted');
      else if (insertion === 0) sessionStorage.removeItem(key);
    } catch {
      // A full or read-only store only affects the next room's initial pose.
    }
  });
} catch {
  // Navigation and inspection still work with browser storage disabled.
}

const id = roomAt(window.location.pathname);
const page = id ? <ExhibitRoom id={id} /> : <Atelier />;
const container = document.getElementById('atelier');
if (container) {
  if (container.firstElementChild) hydrateRoot(container, page);
  else createRoot(container).render(page);
}
