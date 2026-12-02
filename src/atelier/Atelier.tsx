import { useSyncExternalStore, useRef } from 'react';
import { GalleryWalk } from './GalleryWalk';
import { content } from '../content';
import { Collection, collectionOrder } from './Collection';
import '../design/fonts.css';
import './atelier.css';

const { contact, gallery } = content;

function MuseumMark() {
  return (
    <svg
      className="atelier-mark"
      viewBox="0 0 42 36"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinejoin="round"
    >
      <path d="M3 32V10l12-6v23l-12 5Zm12-5V7l12-4v23l-12 5m12-5V7l12-3v23l-12 4" />
    </svg>
  );
}

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return (
    <svg className="atelier-arrow" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d={diagonal ? 'M5 15 15 5M5 5h10v10' : 'M2 10h15m-6-6 6 6-6 6'}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const subscribeHash = (listener: () => void) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};
const clientHash = () => window.location.hash;
const serverHash = () => null;
export function Atelier() {
  const hash = useSyncExternalStore(subscribeHash, clientHash, serverHash);
  const ready = hash !== null;
  const walk =
    hash === '#walk'
      ? -1
      : hash?.startsWith('#walk-')
        ? collectionOrder.findIndex((id) => hash === '#walk-' + id)
        : null;
  const entrance = useRef<HTMLButtonElement>(null);
  function closeWalk() {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    requestAnimationFrame(() => entrance.current?.focus({ preventScroll: true }));
  }
  return (
    <div className="atelier" id="museum-entrance">
      <a className="atelier-skip" href="#collection">
        Skip to collection
      </a>
      <header className="atelier-masthead">
        <div className="atelier-frame atelier-masthead-inner">
          <a
            href="#museum-entrance"
            className="atelier-brand"
            aria-label="Engineering Museum entrance"
          >
            <MuseumMark />
            <span>Emeka Nduka-Nwagbo</span>
          </a>
          <nav aria-label="Museum navigation" className="atelier-navigation">
            <a href="#collection">Collection</a>
            <a href="#front-desk">Front desk</a>
            <a href="/resume/" className="atelier-resume">
              Résumé <Arrow diagonal />
            </a>
          </nav>
        </div>
      </header>
      <main>
        <section className="atelier-frame atelier-hero" aria-labelledby="atelier-title">
          <div className="atelier-introduction">
            <p className="atelier-kicker">
              <span className="atelier-rule" /> Portfolio · {contact.location}
            </p>
            <h1 id="atelier-title">
              The Engineering <em>Museum</em>
            </h1>
            <p className="atelier-intro-copy">
              A collection of software, systems, and community work by Emeka Nduka-Nwagbo, told
              through objects.
            </p>
            <div className="atelier-hero-actions">
              {ready && (
                <button
                  ref={entrance}
                  className="atelier-primary"
                  type="button"
                  onClick={() => {
                    window.location.hash = 'walk';
                  }}
                >
                  Walk the gallery <Arrow />
                </button>
              )}
              <a className={ready ? 'atelier-quiet-link' : 'atelier-primary'} href="#collection">
                Explore the collection <Arrow />
              </a>
              <a className="atelier-quiet-link" href="/?mode=museum">
                Take the night walk <Arrow diagonal />
              </a>
            </div>
          </div>
          <figure className="atelier-gallery">
            <img
              src="/atelier/gallery.webp"
              width="1600"
              height="800"
              alt="Sunlight falls across a layered glass sphere and sculptures on stone plinths in an arched gallery."
              fetchPriority="high"
            />
          </figure>
        </section>
        <Collection />
        <section id="front-desk" className="atelier-desk" aria-labelledby="atelier-desk-title">
          <div className="atelier-frame atelier-desk-inner">
            <div className="atelier-desk-heading">
              <p className="atelier-kicker">
                <span className="atelier-rule" /> Contact
              </p>
              <h2 id="atelier-desk-title">
                The front <em>desk.</em>
              </h2>
            </div>
            <picture className="atelier-desk-portrait">
              <source
                type="image/avif"
                srcSet="/images/headshot-400.avif 400w, /images/headshot-800.avif 800w"
                sizes="(max-width: 660px) 72vw, 320px"
              />
              <source
                type="image/webp"
                srcSet="/images/headshot-400.webp 400w, /images/headshot-800.webp 800w"
                sizes="(max-width: 660px) 72vw, 320px"
              />
              <img
                src="/images/headshot-400.jpg"
                srcSet="/images/headshot-400.jpg 400w, /images/headshot-800.jpg 800w"
                sizes="(max-width: 660px) 72vw, 320px"
                width="400"
                height="500"
                loading="lazy"
                decoding="async"
                alt={`Portrait of ${contact.name}`}
              />
            </picture>
            <div className="atelier-desk-copy">
              <p>{gallery.desk.body.text}</p>
              <a className="atelier-primary" href={`mailto:${contact.email}`}>
                Email Emeka <Arrow diagonal />
              </a>
              <div className="atelier-desk-links">
                <a href={contact.linkedin}>
                  LinkedIn <Arrow diagonal />
                </a>
                {contact.github && (
                  <a href={contact.github}>
                    GitHub <Arrow diagonal />
                  </a>
                )}
                <a href="/resume.pdf">
                  Résumé (PDF) <Arrow diagonal />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>
      {walk !== null && <GalleryWalk key={walk} start={walk} onClose={closeWalk} />}
      <footer className="atelier-frame atelier-footer">
        <span>
          {contact.name} <span aria-hidden="true">/</span> {contact.location}
        </span>
        <a href="/?mode=museum">
          Enter the night walk <Arrow diagonal />
        </a>
      </footer>
    </div>
  );
}
