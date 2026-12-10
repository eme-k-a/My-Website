// Exhibit manifest (ARCHITECTURE §7.2, §7.3): eager and tiny; the object is its own lazy chunk.
import { defineExhibit } from '../_kit';

export default defineExhibit({
  id: 'cfia',
  title: 'The Ticket Spindle',
  load: () => import('./TicketSpindle'),
  // v1.3 Blender test: 8,704 triangles drawn (box 1,220, spindle 1,184, 15 tickets of 228 and
  // 15 stamps of 192), 4 draw calls, and one baked AO atlas (5.6 MB at 1024 px on high).
  budget: { triangles: 10000, drawCalls: 6, textureMB: 6 },
  motion: 'slow',
});
