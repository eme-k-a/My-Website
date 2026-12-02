import { defineExhibit } from '../_kit';

export default defineExhibit({
  id: 'nsbe-mun',
  title: 'The Chapter Address',
  load: () => import('./ChapterAddress'),
  budget: { triangles: 256, drawCalls: 12, textureMB: 5 },
  motion: 'none',
});
