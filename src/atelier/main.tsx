import { createRoot, hydrateRoot } from 'react-dom/client';
import { Atelier } from './Atelier';

import { ExhibitRoom } from './ExhibitRoom';
import { roomAt } from './rooms';

const id = roomAt(window.location.pathname);
const page = id ? <ExhibitRoom id={id} /> : <Atelier />;
const container = document.getElementById('atelier');
if (container) {
  if (container.firstElementChild) hydrateRoot(container, page);
  else createRoot(container).render(page);
}
