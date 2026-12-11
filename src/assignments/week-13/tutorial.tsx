// The tutorial: a tab beside the search that opens a short walk through the map. A spotlight points at the real control
// while a card explains it. It opens only when the tab is clicked, never by itself.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import './tutorial.css';

type Place = 'below' | 'right' | 'left' | 'inside' | 'below-end';
interface Step {
  title: string;
  body: ReactNode[];
  // The parts of the page it points at. Their outer edges are joined. A step whose parts are all missing (a panel that is
  // closed, a view without Color by) shows its card in the middle with no spotlight.
  targets: string[];
  place: Place;
  inset?: { left?: number }; // trims the target, in layout pixels
}

const STEPS: Step[] = [
  {
    title: 'See how the data changes over time',
    body: [
      <>
        Drag the <b>year slider</b> to change the year. The four metrics update accordingly.
      </>,
      <>
        Hover the <b>?</b> beside a label for what it means.
      </>,
    ],
    targets: ['.sf-kpis'],
    place: 'below',
  },
  {
    title: 'Choose a view',
    body: [
      <>
        <b>Map</b> is the main view. <b>Tier</b> compares mini, mid-size and big chains side by side. <b>Makeup</b> places each neighborhood by what its restaurants are. <b>Change</b> shows how chain share and restaurants moved over time.
      </>,
    ],
    targets: ['.sf-views'],
    place: 'right',
  },
  {
    title: 'Pick what the colors show',
    body: [
      <>
        <b>Color by</b> switches the shading between chain share, one tier of chain, or how similar a neighborhood is to the others.
      </>,
      <>In the legend, click a band to show only those neighborhoods.</>,
    ],
    targets: ['.sf-modes', '.sf-legend'],
    place: 'right',
  },
  {
    title: 'Explore the map',
    body: [
      <>
        Hover a neighborhood for its name and chain share, and click it to open its details. Press <b>Compare</b> to set it beside a second or third.
      </>,
      <>Scroll to zoom and drag to pan. The menu beside the year chip jumps to a borough.</>,
    ],
    targets: ['.sf-stage'],
    place: 'inside',
    inset: { left: 284 },
  },
  {
    title: 'See the restaurants',
    body: [
      <>
        The <b>Restaurants</b> tab lists every restaurant on record for the area you are looking at, with its cuisine and chain tier.
      </>,
      <>Filter by cuisine, sort a column, or click a row to find it on the map.</>,
    ],
    targets: ['.sf-panel [data-tab="restaurants"]'],
    place: 'left',
  },
  {
    title: 'Search for a place',
    body: [
      <>
        Type a neighborhood or a restaurant. Choosing a <b>chain</b> shows every one of its locations on the map. You can also compare two or three chains side by side, similarly to neighborhoods.
      </>,
    ],
    targets: ['.sf-search'],
    place: 'below-end',
  },
];

const GAP = 14;
const EDGE = 12;

interface Layout {
  spot: { left: number; top: number; width: number; height: number } | null;
  card: { left: number; top: number };
}

export function Tutorial() {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [layout, setLayout] = useState<Layout | null>(null);
  const tabRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const last = STEPS.length - 1;

  const close = useCallback(() => {
    setOpen(false);
    tabRef.current?.focus({ preventScroll: true });
  }, []);

  // Where the spotlight and the card go, measured from the page as it is now. Measured against the app's own box, because the
  // interface can be drawn at a scale, so its coordinates are not the window's.
  const measure = useCallback(() => {
    const root = tabRef.current?.closest<HTMLElement>('.sf');
    const card = cardRef.current;
    if (!root || !card) return;
    const rr = root.getBoundingClientRect();
    const k = root.clientWidth ? rr.width / root.clientWidth : 1;
    const step = STEPS[i];
    let box: { l: number; t: number; r: number; b: number } | null = null;
    for (const sel of step.targets) {
      const el = root.querySelector<HTMLElement>(sel);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const b = { l: (r.left - rr.left) / k, t: (r.top - rr.top) / k, r: (r.right - rr.left) / k, b: (r.bottom - rr.top) / k };
      box = box ? { l: Math.min(box.l, b.l), t: Math.min(box.t, b.t), r: Math.max(box.r, b.r), b: Math.max(box.b, b.b) } : b;
    }
    const vw = root.clientWidth;
    const vh = root.clientHeight;
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    if (box && step.inset?.left) box.l += step.inset.left;
    let x: number;
    let y: number;
    if (!box) {
      x = (vw - w) / 2;
      y = (vh - h) / 2;
    } else {
      const side = step.place;
      if (side === 'below') {
        x = box.l + 250;
        y = box.b + GAP;
      } else if (side === 'below-end') {
        x = box.r - w;
        y = box.b + GAP;
      } else if (side === 'right') {
        x = box.r + GAP;
        y = box.t;
      } else if (side === 'left') {
        x = box.l - w - GAP;
        y = box.t;
      } else {
        x = box.l + 32;
        y = box.t + 56;
      }
      // A side with no room falls back to the other one
      if (side === 'right' && x + w > vw - EDGE) x = box.l - w - GAP;
      if (side === 'left' && x < EDGE) x = box.r + GAP;
    }
    x = Math.max(EDGE, Math.min(vw - w - EDGE, x));
    y = Math.max(EDGE, Math.min(vh - h - EDGE, y));
    setLayout({
      spot: box ? { left: box.l, top: box.t, width: box.r - box.l, height: box.b - box.t } : null,
      card: { left: x, top: y },
    });
  }, [i]);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
  }, [open, i, measure]);

  useEffect(() => {
    if (!open) return;
    const again = () => measure();
    window.addEventListener('resize', again);
    // Panels and the map settle a moment after the page does
    const t = window.setTimeout(again, 350);
    return () => {
      window.removeEventListener('resize', again);
      window.clearTimeout(t);
    };
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;
    nextRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      } else if (e.key === 'ArrowRight') setI((n) => Math.min(last, n + 1));
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, close, last]);

  const step = STEPS[i];
  return (
    <>
      <button
        type="button"
        ref={tabRef}
        className="sf-tutab"
        aria-expanded={open}
        aria-controls={id}
        aria-label="Tutorial"
        onClick={() => {
          if (open) close();
          else {
            setI(0);
            setLayout(null);
            setOpen(true);
          }
        }}
      >
        <svg width="21.6" height="21.6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.4 9.6a2.7 2.7 0 1 1 3.9 2.4c-.8.4-1.3 1-1.3 1.9" />
          <circle cx="12" cy="16.9" r="0.6" fill="currentColor" />
        </svg>
        <span className="sf-tutab-label">
          <span>Tutorial</span>
        </span>
      </button>
      {open && (
        <div className="sf-tour" id={id} role="dialog" aria-label="How to use this tool">
          <div
            className="sf-tour-spot"
            style={layout?.spot ? { left: layout.spot.left, top: layout.spot.top, width: layout.spot.width, height: layout.spot.height } : { opacity: 0 }}
          />
          <div className="sf-tour-card" ref={cardRef} style={layout ? { left: layout.card.left, top: layout.card.top } : { visibility: 'hidden' }}>
            <button type="button" className="sf-tour-x" aria-label="Close tutorial" onClick={close}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="m3.5 3.5 9 9m0-9-9 9" />
              </svg>
            </button>
            <h3>{step.title}</h3>
            <div aria-live="polite">
              {step.body.map((b, n) => (
                <p key={n}>{b}</p>
              ))}
            </div>
            <div className="sf-tour-foot">
              {/* The Findings page's plates, without the fork and knife and without the lift */}
              <ol className="sf-story-dots sf-tour-dots" aria-label="Steps">
                {STEPS.map((s, n) => (
                  <li key={s.title}>
                    <button type="button" className={n < i ? 'is-done' : undefined} aria-current={i === n ? 'step' : undefined} aria-label={`Step ${n + 1}: ${s.title}`} onClick={() => setI(n)}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle className="sf-plate-ring" cx="12" cy="12" r="10" />
                        <circle className="sf-plate-dish" cx="12" cy="12" r="5" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ol>
              <div className="sf-tour-nav">
                <button type="button" disabled={i === 0} onClick={() => setI(i - 1)}>
                  Back
                </button>
                <button type="button" ref={nextRef} className="is-go" onClick={() => (i === last ? close() : setI(i + 1))}>
                  {i === last ? 'Done' : 'Next'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
