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
type Sheet = 'closed' | 'half' | 'full';
const ORDER: Sheet[] = ['closed', 'half', 'full'];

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
  const step = (d: number) => setSheet((s) => ORDER[Math.max(0, Math.min(2, ORDER.indexOf(s) + d))]);
  const open = sheet !== 'closed';
  // The map is fitted into what the chips, the rail and the dock leave clear
  const pad = { top: 56, left: 12, right: 12, bottom: open ? Math.round(stageH * 0.52) + 24 : stackH + 20 };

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
          <div className={`sfm-card${folded ? ' is-folded' : ''}`}>
            <button
              type="button"
              className="sfm-fold"
              aria-expanded={!folded}
              aria-label={folded ? 'Show the map controls' : 'Hide the map controls'}
              onClick={() => setFolded((f) => !f)}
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

        <aside className="sf-panel sfm-sheet" aria-label={`Details: ${title}`}>
          <button
            type="button"
            className="sfm-sheet-handle"
            aria-expanded={open}
            aria-label={sheet === 'full' ? `Lower the details for ${title}` : `Raise the details for ${title}`}
            onPointerDown={(e) => (drag.current = e.clientY)}
            onPointerUp={(e) => {
              const dy = drag.current === null ? 0 : e.clientY - drag.current;
              drag.current = null;
              if (dy < -30) step(1);
              else if (dy > 30) step(-1);
              else setSheet((s) => (s === 'full' ? 'half' : 'full'));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSheet((s) => (s === 'full' ? 'half' : 'full'));
              }
            }}
          >
            <i aria-hidden="true" />
            <span>{title}</span>
          </button>
          <div className="sfm-sheet-body" inert={!open}>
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
