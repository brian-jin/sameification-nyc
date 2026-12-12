// Same-ification NYC, the compact format: phones and half-width windows (900px and under). It is separate from the desktop shell.
// A full-bleed map, a card rail of the key figures, and a dock at the thumb's reach that holds the color choice. Details open in a
// sheet on top. All styles are in mobile.css under .sfm. The data, the map and the views are the same components the desktop uses.
import { useEffect, useRef, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { LENSES, ChangePlot, MakeupPlot, TierGrid } from './lenses';
import type { Lens } from './lenses';
import { MapView } from './MapView';
import { Icon, StateLink } from './ui';
import type { Patch } from './ui';
import { KpiStrip, Legend, ModeSwitch, PanelContent, headlineOf } from './views';
import type { Ctx } from './views';
import './mobile.css';

// Phones and half-width windows, and any window too short for the desktop layout
export const COMPACT_QUERY = '(max-width: 900px)';

const SECTIONS = [
  { view: 'map', icon: 'pin', label: 'Map' },
  { view: 'story', icon: 'findings', label: 'Findings' },
  { view: 'method', icon: 'method', label: 'Methodology' },
] as const;

// The bottom tab bar. It is the page navigation on every page, where the desktop has icons in the top bar.
export function MobileTabs({ view, href }: { view: string; href: (p: Patch) => string }) {
  return (
    <nav className="sfm-tabs" aria-label="Sections">
      {SECTIONS.map((s) => (
        <StateLink key={s.view} to={href({ v: s.view })} aria-current={view === s.view ? 'page' : undefined}>
          <Icon name={s.icon} size={22} />
          <span>{s.label}</span>
        </StateLink>
      ))}
    </nav>
  );
}

export type MobileExplorerProps = {
  ctx: Ctx;
  title: string;
  lens: Lens | null;
  onLens: (l: Lens | null) => void;
  chips: ReactNode;
  yearControl: ReactNode;
  filter: Set<number>;
  onFilter: (next: Set<number>) => void;
  onPreview: (c: number | null) => void;
  activeClasses: Set<number> | null;
  mapProps: Omit<ComponentProps<typeof MapView>, 'pad' | 'roomy'>;
  entering?: boolean; // arriving from the home page
};

// The View choice (Map, Tier, Makeup, Change) as a row of pills
function ViewPills({ lens, onLens }: { lens: Lens | null; onLens: (l: Lens | null) => void }) {
  return (
    <div className="sf-views sfm-views">
      <div className="sf-seg" role="group" aria-label="View">
        {LENSES.map((l) => (
          <button key={l.key} type="button" aria-pressed={(lens ?? 'map') === l.key} onClick={() => onLens(l.key === 'map' ? null : l.key)}>
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// The Tier, Makeup and Change views
function LensBody({ ctx, lens, active }: { ctx: Ctx; lens: Lens; active: Set<number> | null }) {
  return (
    <>
      {lens === 'tiers' && <TierGrid ctx={ctx} active={active} />}
      {lens === 'makeup' && <MakeupPlot ctx={ctx} active={active} />}
      {lens === 'change' && <ChangePlot ctx={ctx} active={null} />}
    </>
  );
}

// What is picked, as one string, so a change of pick can be noticed
function pickKey(ctx: Ctx) {
  const { sel, cmp, third, brands, boro } = ctx;
  return `${sel?.id ?? ''}|${cmp?.id ?? ''}|${third?.id ?? ''}|${brands.map((b) => b.name).join('|')}|${boro?.key ?? ''}`;
}
const NOTHING = '||||';

// ---------------------------------------------------------------------------------------------------------------------
type Sheet = 'closed' | 'peek' | 'half' | 'full';
const ORDER: Sheet[] = ['closed', 'peek', 'half', 'full'];
const raise = (s: Sheet): Sheet => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'half');

// A downward swipe, by finger or by mouse drag (a half-width desktop window uses the same layout). `onSwipe` runs once per gesture,
// when the pointer has moved far enough down and mostly straight down. A finger uses touch events, not pointer events: when a swipe
// starts on something that scrolls, the browser takes the pointer, but the touch events keep coming. `allow` can refuse a start
// (on a slider, or on a list that is not at its top).
function useSwipeDown(onSwipe: () => void, allow: (target: EventTarget | null) => boolean, distance = 36, onUp?: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const move = (x: number, y: number) => {
    const s = start.current;
    if (!s) return;
    const dy = y - s.y;
    if (dy > distance && dy > Math.abs(x - s.x) * 1.5) {
      start.current = null;
      onSwipe();
    } else if (onUp && -dy > distance && -dy > Math.abs(x - s.x) * 1.5) {
      start.current = null;
      onUp();
    }
  };
  const clear = () => {
    start.current = null;
  };
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      start.current = allow(e.target) ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchMove: (e: React.TouchEvent) => move(e.touches[0].clientX, e.touches[0].clientY),
    onTouchEnd: clear,
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) start.current = allow(e.target) ? { x: e.clientX, y: e.clientY } : null;
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && e.buttons === 1) move(e.clientX, e.clientY);
    },
    onPointerUp: clear,
    onPointerLeave: clear,
  };
}

export function MobileExplorer({ ctx, title, lens, onLens, chips, yearControl, filter, onFilter, onPreview, activeClasses, mapProps, entering = false }: MobileExplorerProps) {
  const { act, picking, pickingThird } = ctx;
  const key = pickKey(ctx);
  const [sheet, setSheet] = useState<Sheet>(key === NOTHING ? 'closed' : 'half');
  // Which of the three controls the card is showing. The Change view colors by rise and fall, so it has no Color by.
  const [tabRaw, setTab] = useState<'color' | 'view'>('view');
  const tabs: ['color' | 'view', string][] = [
    ['view', 'View'],
    ...(lens === 'change' ? [] : ([['color', 'Color by']] as ['color', string][])),
  ];
  const tab = tabs.some(([k]) => k === tabRaw) ? tabRaw : 'view';
  const head = headlineOf(ctx);
  const [folded, setFolded] = useState(false); // the controls card can be folded away, leaving only the headline row
  // The sheet follows what is picked. Adjusted while rendering, not in an effect, so no frame shows the old size.
  const now = `${key}|${picking || pickingThird}`;
  const [seen, setSeen] = useState(now);
  if (seen !== now) {
    setSeen(now);
    // It opens when something is picked, and is never closed for the visitor: clearing the pick leaves it open on the whole city
    setSheet((s) => (s === 'closed' && key !== NOTHING ? 'half' : s));
  }

  const stageRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const [stageH, setStageH] = useState(600);
  const [stackH, setStackH] = useState(180);
  useEffect(() => {
    const ro = new ResizeObserver(() => {
      if (stageRef.current) setStageH(Math.round(stageRef.current.clientHeight));
      if (stackRef.current) setStackH(Math.round(stackRef.current.offsetHeight));
    });
    if (stageRef.current) ro.observe(stageRef.current);
    if (stackRef.current) ro.observe(stackRef.current);
    return () => ro.disconnect();
  }, []);

  const drag = useRef<number | null>(null);
  const moved = useRef(false);
  const cardDrag = useRef<number | null>(null);
  const cardMoved = useRef(false);
  const [cardY, setCardY] = useState(0);
  const sheetEl = useRef<HTMLElement>(null);
  const [dragY, setDragY] = useState(0); // how far the handle has been pulled while it is held
  const step = (d: number) => setSheet((s) => ORDER[Math.max(0, Math.min(3, ORDER.indexOf(s) + d))]);
  const open = sheet !== 'closed';
  // Swiping down on the controls card folds it; swiping down on the details, from the top of them, lowers them a step
  // (From anywhere on the card, the year slider included: it only counts when the drag is far and mostly straight down)
  const cardSwipe = useSwipeDown(() => setFolded(true), () => true);
  const sheetBody = useRef<HTMLDivElement>(null);
  const sheetSwipe = useSwipeDown(
    () => step(-1),
    () => (sheetBody.current?.scrollTop ?? 0) <= 0,
    44,
    () => setSheet((s) => (s === 'half' ? 'full' : s)),
  );
  // The map is fitted into what the chips, the rail and the dock leave clear
  const pad = { top: 56, left: 12, right: 12, bottom: sheet === 'closed' ? stackH + 20 : sheet === 'peek' ? 76 : Math.round(stageH * 0.52) + 24 };

  return (
    <main className={`sf-explorer sfm-explorer sfm-dock${entering ? ' is-entering' : ''}`}>
      <div className={`sf-stage sfm-stage${lens ? ` is-lens lens-${lens}` : ''} sheet-${sheet}`} ref={stageRef}>
        {lens ? (
          <section
            className="sf-lens sfm-lens"
            aria-label={LENSES.find((l) => l.key === lens)?.label}
            style={{ paddingBottom: stackH + 20 }}
          >
            {chips}
            <LensBody ctx={ctx} lens={lens} active={activeClasses} />
          </section>
        ) : (
          <>
            <MapView {...mapProps} pad={pad} roomy />
            <div className="sfm-top-chips">{chips}</div>
          </>
        )}

        <div className="sfm-stack" ref={stackRef} inert={open}>
          <div className={`sfm-card${folded ? ' is-folded' : ''}`} {...cardSwipe} style={cardY ? { translate: `0 ${cardY}px` } : undefined}>
            <button
              type="button"
              className="sfm-fold"
              aria-expanded={!folded}
              aria-label={folded ? 'Show the map controls' : 'Hide the map controls'}
              onClick={() => {
                if (!cardMoved.current) setFolded((f) => !f);
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                cardDrag.current = e.clientY;
                cardMoved.current = false;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (cardDrag.current === null) return;
                const dy = e.clientY - cardDrag.current;
                if (Math.abs(dy) > 6) cardMoved.current = true;
                // The card follows the pointer down; pulled up it only gives a little
                if (cardMoved.current) setCardY(folded ? Math.min(0, dy) / 4 : Math.max(0, dy));
              }}
              onPointerUp={(e) => {
                const dy = cardDrag.current === null ? 0 : e.clientY - cardDrag.current;
                cardDrag.current = null;
                setCardY(0);
                if (!cardMoved.current) return;
                // Past a short pull it settles folded (down) or open (up); otherwise it springs back
                if (dy > 40) setFolded(true);
                else if (dy < -40) setFolded(false);
              }}
              onPointerCancel={() => {
                cardDrag.current = null;
                setCardY(0);
              }}
            >
              <i aria-hidden="true" />
            </button>
            <div className="sfm-controls-body" hidden={folded}>
              {/* The year is its own strip above the tabs, always in view */}
              <div className="sfm-yearbar">{yearControl}</div>
              <div className="sfm-ut" role="tablist" aria-label="Map controls">
                {tabs.map(([k, label]) => (
                  <button key={k} type="button" role="tab" id={`sfm-tab-${k}`} aria-selected={tab === k} aria-controls={`sfm-panel-${k}`} onClick={() => setTab(k)}>
                    {label}
                  </button>
                ))}
              </div>
              {/* The three panels share one fixed-height box, so the card never changes size when you move between them */}
              <div className="sfm-panels">
                <div role="tabpanel" id="sfm-panel-color" aria-labelledby="sfm-tab-color" hidden={tab !== 'color'} className="sfm-panel is-color">
                  <ModeSwitch shareOnly={lens === 'tiers'} mode={ctx.mode} onChange={act.setMode} simKind={ctx.simKind} onSimKind={act.setSimKind} />
                  {lens !== 'change' && <Legend ctx={ctx} filter={filter} onFilter={onFilter} onPreview={onPreview} />}
                </div>
                <div role="tabpanel" id="sfm-panel-view" aria-labelledby="sfm-tab-view" hidden={tab !== 'view'} className="sfm-panel is-view">
                  <ViewPills lens={lens} onLens={onLens} />
                </div>
              </div>
            </div>
            <button type="button" className="sfm-headline" onClick={() => setSheet('half')} aria-label={`Show details for ${title}`}>
              <span>
                <b>{head.value}</b> <span>{head.label} &middot; {head.short}</span>
              </span>
              <span className="sfm-up" aria-hidden="true">
                <Icon name="chevron" size={20} />
              </span>
            </button>
          </div>
        </div>

        <aside className="sf-panel sfm-sheet" ref={sheetEl} aria-label={`Details: ${title}`} style={dragY ? { translate: `0 ${dragY}px`, transition: 'none' } : undefined}>
          <div
            className="sfm-sheet-handle"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              drag.current = e.clientY;
              moved.current = false;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (drag.current === null) return;
              const dy = e.clientY - drag.current;
              if (Math.abs(dy) > 6) moved.current = true;
              if (moved.current) setDragY(dy);
            }}
            onPointerUp={(e) => {
              const dy = drag.current === null ? 0 : e.clientY - drag.current;
              drag.current = null;
              setDragY(0);
              if (!moved.current) return;
              // Settle on whichever of the three heights is nearest to where the handle was let go
              const h = sheetEl.current?.offsetHeight ?? 0;
              const at: Record<string, number> = { peek: h - 56, half: h * 0.48, full: 0 };
              const y = (at[sheet] ?? h) + dy;
              const best = (['peek', 'half', 'full'] as const).reduce((a, b) => (Math.abs(at[b] - y) < Math.abs(at[a] - y) ? b : a));
              setSheet(best);
            }}
            onPointerCancel={() => {
              drag.current = null;
              setDragY(0);
            }}
          >
            <button
              type="button"
              className="sfm-sheet-grip"
              aria-expanded={open}
              aria-label={sheet === 'full' || sheet === 'half' ? `Resize the details for ${title}` : `Show the details for ${title}`}
              onClick={() => {
                if (!moved.current) setSheet(raise);
              }}
            >
              <i aria-hidden="true" />
            </button>
            <span>{title}</span>
          </div>
          <div className="sfm-sheet-body" inert={sheet === 'closed' || sheet === 'peek'} ref={sheetBody} {...sheetSwipe}>
            {/* The year stays in reach while the details are open */}
            <div className="sfm-yearbar is-sheet">{yearControl}</div>
            <KpiStrip ctx={ctx} />
            <PanelContent ctx={ctx} />
          </div>
          <button type="button" className="sfm-sheet-close" aria-label="Lower the details" onClick={() => setSheet('closed')}>
            <Icon name="chevron" size={20} />
          </button>
        </aside>
        <p className="sf-sr" role="status" aria-live="polite">
          Showing {title}
        </p>
      </div>
    </main>
  );
}
