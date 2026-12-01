import { useState } from 'react';
import { roomPath } from './rooms';
import { EXHIBIT_IDS, type ExhibitId } from '../content/ids';
import { content } from '../content/index';
import { entryById, organizationOf } from '../content/selectors';
import './collection.css';

const categoryNames = {
  project: 'Projects',
  work: 'Work',
  volunteer: 'Community',
  education: 'Education',
  certifications: 'Credentials',
} as const;
type Category = keyof typeof categoryNames;
type Filter = 'All' | Category;

const lead: readonly ExhibitId[] = ['klarup', 'finance-tracker', 'verafin'];
export const collectionOrder = [...lead, ...EXHIBIT_IDS.filter((id) => !lead.includes(id))];
const objects = collectionOrder.map((id) => ({
  id,
  entry: entryById(content, id),
}));
const filters: Filter[] = ['All', 'project', 'work', 'volunteer', 'education', 'certifications'];

export function objectImage(id: ExhibitId) {
  if (id === 'verafin' || id === 'klarup') return `/studies/${id}.webp`;
  if (id === 'certifications') return '/exhibits/certifications/cabinet.webp';
  return `/exhibits/${id}/${id}-front.webp`;
}

function Arrow() {
  return (
    <svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none">
      <path d="M3 8h10m-4-4 4 4-4 4" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function Collection() {
  const [filter, setFilter] = useState<Filter>('All');
  const visible = objects.filter(({ entry }) => filter === 'All' || filter === entry.kind);
  return (
    <section id="collection" className="atelier-collection" aria-labelledby="collection-heading">
      <div className="atelier-collection__inner">
        <header className="atelier-collection__header">
          <h2 id="collection-heading">The collection</h2>
          <p role="status" aria-live="polite" aria-atomic="true">
            {visible.length} {visible.length === 1 ? 'object' : 'objects'}
          </p>
        </header>
        <div
          className="atelier-collection__filters"
          role="group"
          aria-label="Filter the collection"
        >
          {filters.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
            >
              {option === 'All' ? 'All objects' : categoryNames[option]}
            </button>
          ))}
        </div>
        <ul className="atelier-collection__grid" aria-label="Exhibits">
          {visible.map(({ id, entry }) => {
            const image = objectImage(id);
            const href = roomPath(id);
            const { title } = entry.exhibit;
            return (
              <li key={id}>
                <article className="atelier-collection__card">
                  <a
                    href={href}
                    className="atelier-collection__plate"
                    aria-hidden="true"
                    tabIndex={-1}
                  >
                    <img
                      src={image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      width="640"
                      height="480"
                    />
                  </a>
                  <div className="atelier-collection__label">
                    <span>{organizationOf(entry)}</span>
                    <h3>{title}</h3>
                  </div>
                  <div className="atelier-collection__actions">
                    <a href={href} aria-label={`Inspect ${title}`}>
                      Inspect object <Arrow />
                    </a>
                    <a href={`${href}#story`} aria-label={`Read the story of ${title}`}>
                      Read story
                    </a>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
