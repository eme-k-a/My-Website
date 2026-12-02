import { EXHIBIT_IDS, type ExhibitId } from '../content/ids';

export const roomPath = (id: ExhibitId) => `/museum/exhibit/${id}/`;

export function roomAt(pathname: string): ExhibitId | undefined {
  const path = pathname.endsWith('/') ? pathname : pathname + '/';
  return EXHIBIT_IDS.find((id) => roomPath(id) === path);
}
