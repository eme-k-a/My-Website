import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useSyncExternalStore,
  useState,
  type ReactNode,
} from 'react';
import { content } from '../content';
import type { ExhibitId } from '../content/ids';
import { entryById, organizationOf } from '../content/selectors';
import type { StoryBlock } from '../content/types';
import { MedalViews } from '../overlay/MedalViews';
import { StaticObjectViews } from '../overlay/StaticObjectViews';
import { canInspect, type Inspectable } from '../overlay/inspection';
import { collectionOrder, objectImage } from './Collection';
import { roomPath } from './rooms';
import { StudyObject } from './StudyObject';
import '../design/fonts.css';
import './atelier.css';
import './room.css';

const Inspector = lazy(() => import('./RoomInspector'));
const category = {
  work: 'Work',
  volunteer: 'Community',
  education: 'Education',
  project: 'Projects',
  certifications: 'Credentials',
};

function Plate({ id }: { id: ExhibitId }) {
  const { exhibit } = entryById(content, id);
  return (
    <img
      className="room-plate"
      src={objectImage(id)}
      alt={exhibit.object.text}
      width="640"
      height="480"
    />
  );
}

function SavedViews({ id }: { id: Inspectable }) {
  return (
    <details className="room-saved" id="photographs">
      <summary>View object photographs</summary>
      {id === 'certifications' ? (
        <MedalViews group="room-medals" />
      ) : (
        <StaticObjectViews id={id} group="room-angles" />
      )}
    </details>
  );
}

class ModelBoundary extends Component<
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

const subscribeToClient = () => () => {};
const inBrowser = () => true;
const onServer = () => false;

function ObjectStage({ id }: { id: ExhibitId }) {
  const ready = useSyncExternalStore(subscribeToClient, inBrowser, onServer);
  const [failed, setFailed] = useState(false);
  const [requested, setRotating] = useState<boolean | null>(null);
  const rotating =
    requested ?? (ready && new URLSearchParams(window.location.search).get('from') === 'walk');
  const onLoss = useCallback(() => setFailed(true), []);
  const study = id === 'klarup' || id === 'verafin';
  return (
    <div className="room-stage" id="inspect">
      {study && ready ? (
        <StudyObject id={id} />
      ) : canInspect(id) && rotating && !failed ? (
        <div className="room-interactive">
          <ModelBoundary onLoss={onLoss}>
            <Suspense fallback={<p role="status">Loading object…</p>}>
              <Inspector id={id} onLoss={onLoss} />
            </Suspense>
          </ModelBoundary>
        </div>
      ) : (
        <Plate id={id} />
      )}
      {study && !ready && (
        <a className="room-primary" href={`/studies/#${id}`}>
          Open interactive study
        </a>
      )}
      {canInspect(id) && (
        <>
          {ready && !failed && (
            <button type="button" className="room-primary" onClick={() => setRotating(!rotating)}>
              {rotating ? 'Close 3D view' : 'Inspect in 3D'}
            </button>
          )}
          {failed && (
            <p role="status">
              The interactive view is unavailable. Explore the object photographs below.
            </p>
          )}
          <SavedViews id={id} />
        </>
      )}
    </div>
  );
}

function Story({ block }: { block: StoryBlock }) {
  if (block.type === 'p') return <p>{block.text}</p>;
  if (block.type === 'list')
    return (
      <ul>
        {block.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    );
  return (
    <figure>
      <img src={block.src} alt={block.alt} loading="lazy" />
      {block.caption && <figcaption>{block.caption}</figcaption>}
    </figure>
  );
}

export function ExhibitRoom({ id }: { id: ExhibitId }) {
  const entry = entryById(content, id);
  const { exhibit } = entry;
  const index = collectionOrder.indexOf(id);
  const client = useSyncExternalStore(subscribeToClient, inBrowser, onServer);
  const fromWalk = client && new URLSearchParams(window.location.search).get('from') === 'walk';
  const adjacent = [collectionOrder[index - 1], collectionOrder[index + 1]];
  return (
    <div className="atelier room">
      <a className="atelier-skip" href="#story">
        Skip to the story
      </a>
      <header className="room-bar atelier-frame">
        <a href={fromWalk ? '/museum/#walk-' + id : '/museum/#collection'}>
          <span aria-hidden="true">←</span> {fromWalk ? 'Return to plinth' : 'Collection'}
        </a>
        <nav aria-label="Museum navigation">
          <a href="/museum/">Engineering Museum</a>
          <a href="/resume/">Résumé</a>
        </nav>
      </header>
      <main className="atelier-frame room-inner">
        <header className="room-title">
          <p>
            {category[entry.kind]} <span aria-hidden="true">/</span> {organizationOf(entry)}
          </p>
          <h1>{exhibit.title}</h1>
        </header>
        <div className="room-display">
          <ObjectStage id={id} key={id} />
          <aside className="room-label" aria-labelledby="room-label-heading">
            <h2 id="room-label-heading">The object</h2>
            <p>{exhibit.object.text}</p>
            <a href="#story">
              Read the story <span aria-hidden="true">↓</span>
            </a>
          </aside>
        </div>
        <section id="story" className="room-story" aria-labelledby="room-story-heading">
          <div className="room-story-title">
            <h2 id="room-story-heading">The story</h2>
            <p>{exhibit.caption}</p>
          </div>
          <div className="room-story-text">
            {exhibit.curatorNote && <blockquote>{exhibit.curatorNote.text}</blockquote>}
            {exhibit.story.map((block, i) => (
              <Story key={i} block={block} />
            ))}
            {exhibit.takeaway && <blockquote>{exhibit.takeaway.text}</blockquote>}
            {exhibit.links.length > 0 && (
              <ul className="room-links">
                {exhibit.links.map((l) => (
                  <li key={l.href}>
                    <a href={l.href}>
                      {l.label} <span aria-hidden="true">↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
        <nav className="room-pagination" aria-label="Browse adjacent exhibits">
          {adjacent.map(
            (other, i) =>
              other && (
                <a key={other} href={roomPath(other)}>
                  <span>{i === 0 ? 'Previous object' : 'Next object'}</span>
                  <strong>{entryById(content, other).exhibit.title}</strong>
                </a>
              ),
          )}
        </nav>
      </main>
    </div>
  );
}
