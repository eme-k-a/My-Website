// Exhibit manifest (ARCHITECTURE §7.2, §7.3): eager and tiny; the object is its own lazy chunk.
import { defineExhibit } from '../_kit';

export default defineExhibit({
  id: 'klarup',
  title: 'Someone Showed Up',
  load: () => import('./SessionDisc'),
  // v1.3 Blender test: the foot adds 9,968 triangles and a baked AO texture (5.6 MB at 1024 px).
  budget: { triangles: 13000, drawCalls: 20, textureMB: 6 },
  motion: 'slow',
});
