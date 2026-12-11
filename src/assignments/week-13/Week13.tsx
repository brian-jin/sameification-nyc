// Same-ification NYC: root component, top bar, and the map explorer.
// Rebuilt from an earlier Week 13 prototype, which this app replaced. See README.md, PLAN.md and NOTES.md in this folder.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import './tokens.css';
import './app.css';
import './story.css';
import {
  LATEST_YEAR,
  BOROS,
  MIN_CHAIN_RESTAURANTS,
  YEARS,
  boroLabel,
  classOf,
  isBoroId,
  makeBreaks,
  modeValue,
  subjectById,
  useData,
  useYearData,
  withSimKind,
  yearKind,
} from './data';
import type { Bounds, Brand, Data, Mode, Nbhd, Place, SimKind } from './data';
import { ChangePlot, LENSES, MakeupPlot, TierGrid } from './lenses';
import type { Lens } from './lenses';
import { MapView } from './MapView';
import type { Pad } from './MapView';
import { Landing, Methodology } from './pages';
import { Tutorial } from './tutorial';
import { installBounce } from './bounce';
import { Story } from './story';
import { CtlLabel, Icon, LoadingMark, LogoMark, StateLink, useMedia, useUrl } from './ui';
import type { Patch } from './ui';
import {
  KpiSkeleton,
  KpiStrip,
  Legend,
  YearControl,
  ModeSwitch,
  PanelContent,
  PanelSkeleton,
  Search,
  modeMeta,
  panelTitle,
} from './views';
import type { Actions, Ctx } from './views';

const MODES: Mode[] = ['share', 'mini', 'mid', 'big', 'sim'];
type Sheet = 'peek' | 'half' | 'full';
// Playing used to hold each year for 1500ms after it had finished loading. It is now 1.5x faster. Loading a year takes time too, and
// it counts toward the step, so the whole step (loading plus the hold) is the old step divided by 1.5, on any machine.
const PLAY_HOLD_MS = 1500;
const PLAY_SPEEDUP = 1.5;

// The chip row tells its chips whether it is already on screen. A chip that arrives into a row that is showing pops in; the chips a freshly
// mounted row starts with (a view switch mounts the row again) just appear, so buttons that stay the same do not animate again.
let prevWanted = false; // set once the 2022 comparison has been asked for, so a later visit to the map does not wait again
const ChipsLive = createContext(false);
// A small down arrow at the bottom of a scrolling view, shown while there is more below. It sits over the section just before it.
function ScrollHint() {
  const ref = useRef<HTMLButtonElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const box = ref.current?.previousElementSibling as HTMLElement | null;
    if (!box) return;
    let raf = 0;
    const check = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() =>
        setMore(box.scrollHeight - box.scrollTop - box.clientHeight > 12),
      );
    };
    check();
    box.addEventListener('scroll', check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(box);
    const mo = new MutationObserver(check);
    mo.observe(box, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(raf);
      box.removeEventListener('scroll', check);
      ro.disconnect();
      mo.disconnect();
    };
  }, []);
  return (
    <button
      ref={ref}
      type="button"
      className={`sf-scrollhint${more ? ' is-on' : ''}`}
      aria-label="Scroll down for more"
      tabIndex={more ? 0 : -1}
      onClick={() => {
        const box = ref.current?.previousElementSibling as HTMLElement | null;
        box?.scrollBy({ top: box.clientHeight * 0.8, behavior: 'smooth' });
      }}
    >
      <Icon name="down" size={30} />
    </button>
  );
}

function ChipsRow({ className, children }: { className: string; children: ReactNode }) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setLive(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <ChipsLive.Provider value={live}>
      <div className={className} aria-label="Current selection">
        {children}
      </div>
    </ChipsLive.Provider>
  );
}
// The scope chip as a menu: the whole city, or one borough. It names what the page is showing and is also how to change it.
function ScopeMenu({ boroKey, label, onPick }: { boroKey: string | null; label: string; onPick: (key: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const chipRef = useRef<HTMLButtonElement>(null);
  // The chip bounces when the place it names changes, not when it is clicked open
  const was = useRef(label);
  useEffect(() => {
    if (was.current === label) return;
    was.current = label;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    chipRef.current?.animate(
      [{ scale: '1' }, { scale: '0.92', offset: 0.25 }, { scale: '1.05', offset: 0.6 }, { scale: '0.99', offset: 0.82 }, { scale: '1' }],
      { duration: 380, easing: 'ease-out' },
    );
  }, [label]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const options: [string | null, string][] = [[null, 'All of NYC'], ...BOROS.map((k): [string, string] => [k, boroLabel(k)])];
  return (
    <div
      className="sf-scope"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button type="button" ref={chipRef} className="sf-chipbtn" aria-haspopup="true" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((o) => !o)}>
        {label}
        <svg className="sf-scope-caret" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <ul className="sf-scope-menu" id={menuId} role="menu" aria-label="Show">
          {options.map(([k, name]) => (
            <li key={name} role="none">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={k === boroKey}
                onClick={() => {
                  onPick(k);
                  setOpen(false);
                }}
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
function ChipItem({ children }: { children: ReactNode }) {
  const [isNew] = useState(useContext(ChipsLive));
  return <li className={isNew ? 'is-new' : undefined}>{children}</li>;
}

function Explorer({
  data: base,
  searchRef,
  replaceRef,
  entering = false,
}: {
  data: Data;
  searchRef: React.RefObject<HTMLInputElement | null>;
  replaceRef: React.RefObject<((id: string) => boolean) | null>; // the top-bar search hands a chosen neighborhood to the slot being swapped
  entering?: boolean; // arriving from the home page: the map and panels slide into place
}) {
  const { sp, set } = useUrl();
  // ---- Year: every view reads the same data set, recounted for the chosen year ----
  const yRaw = Number(sp.get('y'));
  const year = YEARS.includes(yRaw) && yRaw !== LATEST_YEAR ? yRaw : null;
  const { data: yearData, status: yearStatus } = useYearData(base, year);
  // 2022 figures for the "since 2022" lines under similarity and ranked neighborhoods. They come from the same year-by-year
  // estimate as the slider, which is a large file, so they are asked for a moment after the page has settled.
  // Once asked for, it stays asked for: coming back to the map does not wait again.
  const [wantPrev, setWantPrev] = useState(prevWanted);
  useEffect(() => {
    if (wantPrev) return;
    const t = window.setTimeout(() => {
      prevWanted = true;
      setWantPrev(true);
    }, 1200);
    return () => window.clearTimeout(t);
  }, [wantPrev]);
  const prevYear = useYearData(base, wantPrev ? 2022 : null);
  // ---- Similarity measure: location counts (default) or present or absent ----
  const simKind: SimKind = sp.get('sk') === 'set' ? 'set' : 'mix';
  const data = useMemo(() => withSimKind(yearData, simKind), [yearData, simKind]);
  const prevReady =
    wantPrev && prevYear.status === 'ready' && prevYear.data !== base ? prevYear.data : null;
  const prev = useMemo(
    () => (prevReady ? withSimKind(prevReady, simKind) : null),
    [prevReady, simKind],
  );
  // The latest year, for the lines that compare an earlier year with 2026
  const latestData = useMemo(() => withSimKind(base, simKind), [base, simKind]);
  const shownYear = year ?? LATEST_YEAR;
  const [playing, setPlaying] = useState(false);
  const setYear = useCallback(
    (y: number) => set({ y: y === LATEST_YEAR ? null : String(y) }, true),
    [set],
  );
  const shownAt = useRef(0); // when the year on screen last changed
  useEffect(() => {
    shownAt.current = performance.now();
  }, [shownYear]);
  useEffect(() => {
    if (!playing) return;
    if (shownYear === LATEST_YEAR) return setPlaying(false);
    if (yearStatus !== 'ready') return; // wait for the year on screen before stepping on
    const loading = performance.now() - shownAt.current; // how long this year took to load
    const hold = Math.max(0, (PLAY_HOLD_MS + loading) / PLAY_SPEEDUP - loading);
    const t = window.setTimeout(() => setYear(shownYear + 1), hold);
    return () => window.clearTimeout(t);
  }, [playing, shownYear, yearStatus, setYear]);
  const togglePlay = () => {
    if (playing) return setPlaying(false);
    if (shownYear === LATEST_YEAR) setYear(YEARS[0]);
    setPlaying(true);
  };
  const mobile = useMedia('(max-width: 760px)');
  const [hoverId, setHover] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [sheet, setSheet] = useState<Sheet>('peek');
  const [preview, setPreview] = useState<number | null>(null);
  const [zoomTo, setZoomTo] = useState<string | null>(null); // neighborhood picked while a brand search is on
  const [pin, setPin] = useState<Place | null>(null); // a restaurant picked from the neighborhood's list
  const [listed, setListed] = useState<Place[]>([]); // the restaurants the Restaurants tab is listing, all drawn on the map
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageH, setStageH] = useState(600);
  useEffect(() => {
    if (!stageRef.current) return;
    const ro = new ResizeObserver(([e]) => setStageH(Math.round(e.contentRect.height)));
    ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, []);

  // ---- State read from the URL ----
  // A borough can fill a slot beside neighborhoods. Alone, it is just the borough view.
  const selRaw = subjectById(data, sp.get('n'));
  const cmpRaw = selRaw ? subjectById(data, sp.get('c')) : null;
  const cmp = cmpRaw && cmpRaw.id !== selRaw?.id ? cmpRaw : null;
  const sel = selRaw && (!isBoroId(selRaw.id) || cmp || sp.get('cmp') === '1') ? selRaw : null;
  const picking = !!sel && !cmp && sp.get('cmp') === '1';
  // A third neighborhood joins only once two are chosen. Its color is the third accent.
  const thirdRaw = sel && cmp ? subjectById(data, sp.get('d')) : null;
  const third = thirdRaw && thirdRaw.id !== sel?.id && thirdRaw.id !== cmp?.id ? thirdRaw : null;
  const pickingThird = !!sel && !!cmp && !third && sp.get('cmp') === '2';
  // Which of A, B or C is being swapped for another neighborhood, chosen by a click on the map or a search. Only a slot that is filled can be swapped.
  const [replacingRaw, setReplacing] = useState<number | null>(null);
  const slotCount = sel ? (cmp ? (third ? 3 : 2) : 1) : 0;
  const replacing = replacingRaw !== null && replacingRaw < slotCount ? replacingRaw : null;
  const q = sp.get('q') ?? '';
  const brands = useMemo(
    () =>
      q
        .split('|')
        .map((name) => data.brandByName.get(name))
        .filter((b): b is Brand => !!b)
        .slice(0, 3), // up to three restaurants, in the three accents
    [q, data],
  );
  const boro = !sel
    ? (data.boroByKey.get(sp.get('boro') ?? '') ??
      (selRaw && isBoroId(selRaw.id) ? data.boroByKey.get(selRaw.boro) : null) ??
      null)
    : null;
  const m = sp.get('m') as Mode;
  const mode: Mode = MODES.includes(m) ? m : 'share';
  const lensRaw = sp.get('lens');
  const lens: Lens | null =
    lensRaw === 'tiers' || lensRaw === 'makeup' || lensRaw === 'change' ? lensRaw : null;
  const f = sp.get('f') ?? '';
  const filter = useMemo(
    () =>
      new Set(
        f
          .split(',')
          .filter(Boolean)
          .map(Number)
          .filter((x) => x >= 0 && x < 5),
      ),
    [f],
  );

  // ---- What colors the map ----
  // The bands are cut from 2026, whatever year is showing, so a color means the same thing in every year and the map can be
  // compared across them. (Cut from each year's own spread, they would always put a fifth of neighborhoods in each band.)
  const { values, breaks, classes } = useMemo(() => {
    const values = new Map<string, number>();
    for (const n of data.ranked) {
      const v = modeValue(data, n, mode, sel);
      if (v !== null) values.set(n.id, v);
    }
    const ref = data.latest ? withSimKind(data.latest, simKind) : data;
    const refSel = sel ? (ref.byId.get(sel.id) ?? null) : null;
    const refValues: number[] = [];
    for (const n of ref.ranked) {
      const v = modeValue(ref, n, mode, refSel);
      if (v !== null) refValues.push(v);
    }
    const breaks = makeBreaks(refValues);
    const classes = new Map<string, number>();
    for (const [id, v] of values) classes.set(id, classOf(v, breaks));
    return { values, breaks, classes };
  }, [data, mode, sel, simKind]);

  // ---- Actions ----
  // Puts a neighborhood in slot i (0 is A). One that is already in another slot trades places with it instead.
  const replaceAt = useCallback(
    (i: number, id: string) => {
      const ids = [sel?.id, cmp?.id, third?.id].filter((x): x is string => !!x);
      if (i >= ids.length) return;
      const j = ids.indexOf(id);
      if (j >= 0 && j !== i) [ids[i], ids[j]] = [ids[j], ids[i]];
      else ids[i] = id;
      set({ n: ids[0], c: ids[1] ?? null, d: ids[2] ?? null, cmp: null, boro: null });
      setReplacing(null);
    },
    [sel, cmp, third, set],
  );
  // While a slot is being swapped, the top-right search is outlined and says who it is choosing for, and Escape cancels
  useEffect(() => {
    const input = searchRef.current;
    if (replacing === null || !input) return;
    const box = input.closest('.sf-search');
    const was = input.placeholder;
    box?.setAttribute('data-picking', '');
    input.placeholder = `Search a neighborhood for ${'ABC'[replacing]}`;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReplacing(null);
    };
    window.addEventListener('keydown', esc);
    return () => {
      box?.removeAttribute('data-picking');
      input.placeholder = was;
      window.removeEventListener('keydown', esc);
    };
  }, [replacing, searchRef]);
  useEffect(() => {
    replaceRef.current = (id) => {
      if (replacing === null) return false;
      replaceAt(replacing, id);
      return true;
    };
    return () => {
      replaceRef.current = null;
    };
  }, [replaceRef, replacing, replaceAt]);
  const act = useMemo<Actions>(
    () => ({
      select: (id) => {
        setHover(null);
        if (replacing !== null) {
          replaceAt(replacing, id);
          return;
        }
        if (brands.length) {
          // With restaurants on the map a click picks the neighborhood and keeps the restaurants.
          // A click on a neighborhood that is already picked puts it back, as it does without restaurants.
          if (id === sel?.id) {
            setZoomTo(null);
            set(
              cmp
                ? { n: cmp.id, c: third?.id ?? null, d: null, cmp: null, tab: null }
                : {
                    n: null,
                    c: null,
                    d: null,
                    cmp: null,
                    tab: sp.get('tab') === 'restaurants' ? 'restaurants' : null,
                  },
            );
          } else if (id === cmp?.id) {
            setZoomTo(null);
            set({ c: third?.id ?? null, d: null, cmp: null, tab: null });
          } else if (id === third?.id) {
            setZoomTo(null);
            set({ d: null, cmp: null, tab: null });
          } else {
            setZoomTo(id);
            set({ n: id, boro: null });
          }
        } else if (pickingThird) {
          if (id !== sel?.id && id !== cmp?.id) set({ d: id, cmp: null, tab: null });
        } else if (third) {
          // three are on screen: another pick replaces the last one
          if (id !== sel?.id && id !== cmp?.id) set({ d: id, tab: null });
        } else if (picking || cmp) {
          if (id !== sel?.id) set({ c: id, cmp: null, tab: null });
        } else if (id === sel?.id)
          set({
            n: null,
            c: null,
            d: null,
            cmp: null,
            tab: sp.get('tab') === 'restaurants' ? 'restaurants' : null,
          });
        else
          set({
            n: id,
            c: null,
            d: null,
            cmp: null,
            boro: null,
            tab:
              sp.get('tab') === 'similar' || sp.get('tab') === 'restaurants' ? sp.get('tab') : null,
          });
      },
      // Removing one promotes the ones after it, so A, B and C always fill from the front
      deselectA: () =>
        set(
          cmp
            ? { n: cmp.id, c: third?.id ?? null, d: null, cmp: null, tab: null }
            : {
                n: null,
                c: null,
                d: null,
                cmp: null,
                tab: sp.get('tab') === 'restaurants' ? 'restaurants' : null,
              },
        ),
      deselectB: () => set({ c: third?.id ?? null, d: null, cmp: null, tab: null }),
      deselectC: () => set({ d: null, cmp: null, tab: null }),
      startCompare: () => set({ cmp: '1', c: null, d: null, tab: null }),
      startThird: () => set({ cmp: '2', d: null, tab: null }),
      cancelCompare: () => set({ cmp: null }),
      compareWith: (id) =>
        sel &&
        id !== sel.id &&
        set({ c: id, d: third && third.id !== id ? third.id : null, cmp: null, tab: null }),
      startReplace: (i) => {
        setReplacing(i);
        searchRef.current?.focus(); // the top-right search is ready to type in
      },
      cancelReplace: () => setReplacing(null),
      // A borough chosen while comparing goes where a neighborhood would: the slot being changed, else the empty one, else the last
      pickBoro: (key) => {
        const id = `b:${key}`;
        setHover(null);
        if (replacing !== null) replaceAt(replacing, id);
        else if (id === sel?.id || id === cmp?.id || id === third?.id) return;
        else if (pickingThird || third) set({ d: id, cmp: null, tab: null });
        else set({ c: id, cmp: null, tab: null });
      },
      // Starts a comparison from a borough view, with the borough as A
      compareBoro: (key) =>
        set({ n: `b:${key}`, c: null, d: null, cmp: '1', boro: null, tab: null }),
      replaceAt,
      setOrder: (ids) => set({ n: ids[0] ?? null, c: ids[1] ?? null, d: ids[2] ?? null }),
      setMode: (next) => set({ m: next === 'share' ? null : next, f: null }),
      setSimKind: (k) => set({ sk: k === 'mix' ? null : k, f: null }, true),
      addBrand: (name) => {
        setZoomTo(null);
        const names = brands.map((b) => b.name).filter((x) => x !== name);
        set({ q: [...names.slice(-2), name].join('|') }); // a fourth replaces the oldest
      },
      removeBrand: (name) => {
        setZoomTo(null);
        set({
          q:
            brands
              .map((b) => b.name)
              .filter((x) => x !== name)
              .join('|') || null,
        });
      },
      clearBrands: () => {
        setZoomTo(null);
        set({ q: null });
      },
      setBoro: (key) => set({ boro: key, n: null, c: null, d: null, cmp: null }),
      setTab: (t) => {
        // One update, not two: two in the same tick are both built from the old address, and the second would undo the first
        // Opening Similar neighborhoods colors the map by similarity; leaving it puts the map back to the default coloring
        const leavingSimilar = sp.get('tab') === 'similar' && t !== 'similar';
        set(
          {
            tab: t === 'overview' || t === 'tiers' ? null : t,
            ...(t === 'similar' && sel && sel.simOk ? { m: 'sim', f: null } : {}),
            ...(leavingSimilar && mode === 'sim' ? { m: null, f: null } : {}),
          },
          true,
        );
      },
      focusSearch: () => searchRef.current?.focus(),
      pinPlace: setPin,
      listPlaces: setListed,
      setYear: (y) => {
        setPlaying(false);
        setYear(y);
      },
    }),
    [
      brands,
      picking,
      pickingThird,
      cmp,
      third,
      sel,
      set,
      sp,
      searchRef,
      setYear,
      replacing,
      replaceAt,
      setHover,
    ],
  );

  const ctx: Ctx = {
    data,
    mode,
    simKind,
    sel,
    cmp,
    third,
    picking,
    pickingThird,
    replacing,
    prev: shownYear === LATEST_YEAR ? prev : null,
    now: shownYear === LATEST_YEAR ? null : latestData,
    brands,
    boro,
    values,
    breaks,
    classes,
    hoverId,
    setHover,
    pin,
    tab: sp.get('tab'),
    year: shownYear,
    wantYear: year ?? LATEST_YEAR,
    act,
  };
  const meta = modeMeta(mode, sel, simKind);
  const describe = useCallback(
    (n: Nbhd) =>
      values.has(n.id)
        ? `${meta.fmt(values.get(n.id)!)} ${meta.noun}`
        : n.id === sel?.id && meta.simTo
          ? 'The neighborhood being compared'
          : !n.eligible
            ? 'Too few restaurants to rank'
            : meta.isSim && !n.simOk
              ? `Under ${MIN_CHAIN_RESTAURANTS} chain restaurants, too few to compare`
              : 'No value in this mode',
    [values, meta, sel],
  );

  // ---- Where the map looks ----
  // A neighborhood chosen while restaurants are on the map, whether from the map, a list or the search box, is where the map zooms
  const prevSelId = useRef(sel?.id ?? null);
  useEffect(() => {
    const was = prevSelId.current;
    prevSelId.current = sel?.id ?? null;
    if (sel && sel.id !== was && brands.length) setZoomTo(sel.id);
  }, [sel, brands.length]);

  const focus = useMemo<{ key: string; bounds: Bounds }>(() => {
    const union = (list: Bounds[]): Bounds => [
      [Math.min(...list.map((b) => b[0][0])), Math.min(...list.map((b) => b[0][1]))],
      [Math.max(...list.map((b) => b[1][0])), Math.max(...list.map((b) => b[1][1]))],
    ];
    if (brands.length) {
      const z = zoomTo ? data.byId.get(zoomTo) : null;
      if (z) return { key: `qz:${z.id}`, bounds: z.bounds };
      const pts = brands.flatMap((b) => b.places);
      return {
        key: `q:${q}`,
        bounds: pts.length
          ? union(
              pts.map(
                (p) =>
                  [
                    [p.x, p.y],
                    [p.x, p.y],
                  ] as Bounds,
              ),
            )
          : data.bounds,
      };
    }
    if (picking || pickingThird) return { key: 'pick', bounds: data.bounds };
    if (sel && cmp) {
      const all = [sel, cmp, ...(third ? [third] : [])];
      return {
        key: `c:${all.map((n) => n.id).join(':')}`,
        bounds: union(all.map((n) => n.bounds)),
      };
    }
    if (sel) return { key: `n:${sel.id}`, bounds: sel.bounds };
    if (boro) return { key: `b:${boro.key}`, bounds: boro.bounds };
    return { key: 'city', bounds: data.bounds };
  }, [brands, zoomTo, q, picking, pickingThird, sel, cmp, third, boro, data]);

  // The picked restaurant belongs to the neighborhood, tab and year it was picked in
  const tabNow = sp.get('tab');
  useEffect(() => {
    setPin(null);
  }, [sel?.id, tabNow, shownYear]);

  // The row for the chips is always there (it always holds the year button), so adding or removing a filter never moves or rescales the view
  const pad: Pad = mobile
    ? {
        top: 152,
        left: 12,
        right: 12,
        bottom: sheet === 'peek' ? 192 : Math.round(stageH * 0.52) + 104,
      }
    : { top: 64, left: 304, right: panelOpen ? 424 : 20, bottom: 20 };

  // On a phone, open the sheet when something is selected and get out of the way while picking
  const selKey = `${sel?.id ?? ''}|${cmp?.id ?? ''}|${third?.id ?? ''}|${q}`;
  const firstSel = useRef(true);
  useEffect(() => {
    if (firstSel.current) {
      firstSel.current = false;
      if (selKey !== '|||') setSheet('half');
      return;
    }
    setSheet(selKey === '|||' || picking || pickingThird ? 'peek' : 'half');
  }, [selKey, picking, pickingThird]);

  // Escape steps back one level at a time
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    let done = true;
    if (replacing !== null) act.cancelReplace();
    else if (brands.length) act.clearBrands();
    else if (picking || pickingThird) act.cancelCompare();
    else if (third) act.deselectC();
    else if (cmp) act.deselectB();
    else if (sel) act.deselectA();
    else if (boro) act.setBoro(null);
    else if (filter.size) set({ f: null });
    else if (lens) set({ lens: null });
    else done = false;
    if (done) e.stopPropagation(); // keep the course shell's own Escape shortcut from firing too
  };

  const drag = useRef<number | null>(null);
  const order: Sheet[] = ['peek', 'half', 'full'];
  const stepSheet = (d: number) =>
    setSheet((s) => order[Math.max(0, Math.min(2, order.indexOf(s) + d))]);
  // The Tier page only has chain share, so a map left on another shading falls back to it
  useEffect(() => {
    if (lens === 'tiers' && mode !== 'share') act.setMode('share');
  }, [lens, mode, act]);
  const title = panelTitle(ctx);
  const activeClasses = preview !== null ? new Set([preview]) : filter.size ? filter : null;

  // The chip row. On the map it floats over the top of the stage; in the scrolling views it is the first row of the content and scrolls with it.
  const chips = (
    <ChipsRow className={`sf-chips${lens ? ' is-inline' : ''}`}>
      {(picking || pickingThird) && sel ? (
        <p className="sf-banner" role="status">
          {pickingThird
            ? 'Pick a third neighborhood or borough to compare with'
            : 'Pick a second neighborhood or borough to compare with'}{' '}
          <b>{pickingThird && cmp ? `${sel.name} and ${cmp.name}` : sel.name}</b>
          <button type="button" className="sf-btn" onClick={act.cancelCompare}>
            Cancel
          </button>
        </p>
      ) : (
        <ul>
          {/* Always present and never removable: it states the year every view shows. 2026 is the default. It only states
              the year; the slider above is what changes it, so clicking this does nothing. */}
          <ChipItem>
            <button
              type="button"
              className="sf-chipbtn is-year is-fixed"
              aria-label={
                year === null
                  ? `Showing the ${LATEST_YEAR} snapshot`
                  : `Showing ${year}, ${yearKind(year)}`
              }
              aria-disabled="true"
            >
              {year === null ? `${LATEST_YEAR} snapshot` : `${year} ${yearKind(year)}`}
            </button>
          </ChipItem>
          {/* The scope chip: the whole city until a borough or neighborhood is picked, then that place takes its spot. With no
              neighborhood picked it is a menu, so a borough can be chosen from any view. */}
          {!sel && (
            <ChipItem key="scope">
              <ScopeMenu boroKey={boro?.key ?? null} label={boro ? boro.label : 'All of NYC'} onPick={act.setBoro} />
            </ChipItem>
          )}
          {sel && boro && (
            <ChipItem>
              <button
                type="button"
                className="sf-chipbtn"
                onClick={() => act.setBoro(null)}
                aria-label={`Leave ${boro.label} and show the whole city`}
              >
                {boro.label} <Icon name="x" size={14} />
              </button>
            </ChipItem>
          )}
          {sel && (
            <ChipItem>
              <button
                type="button"
                className="sf-chipbtn is-a"
                onClick={act.deselectA}
                aria-label={`Deselect ${sel.name}`}
              >
                {cmp && <span className="sf-tag t0">A</span>}
                {sel.name} <Icon name="x" size={14} />
              </button>
            </ChipItem>
          )}
          {cmp && (
            <ChipItem>
              <button
                type="button"
                className="sf-chipbtn is-b"
                onClick={act.deselectB}
                aria-label={`Deselect ${cmp.name}`}
              >
                <span className="sf-tag t1">B</span>
                {cmp.name} <Icon name="x" size={14} />
              </button>
            </ChipItem>
          )}
          {third && (
            <ChipItem>
              <button
                type="button"
                className="sf-chipbtn is-c"
                onClick={act.deselectC}
                aria-label={`Deselect ${third.name}`}
              >
                <span className="sf-tag t2">C</span>
                {third.name} <Icon name="x" size={14} />
              </button>
            </ChipItem>
          )}
          {brands.map((b, i) => (
            <ChipItem key={b.name}>
              <button
                type="button"
                className="sf-chipbtn"
                onClick={() => act.removeBrand(b.name)}
                aria-label={`Remove ${b.name} from the map`}
              >
                <i className={`sf-dotkey s${i}`} aria-hidden="true" />
                {b.name} <Icon name="x" size={14} />
              </button>
            </ChipItem>
          ))}
          {filter.size > 0 && (
            <ChipItem>
              <button
                type="button"
                className="sf-chipbtn"
                onClick={() => set({ f: null }, true)}
                aria-label="Remove the legend filter"
              >
                {filter.size} of 5 bands <Icon name="x" size={14} />
              </button>
            </ChipItem>
          )}
        </ul>
      )}
    </ChipsRow>
  );

  return (
    <main className={`sf-explorer${entering ? ' is-entering' : ''}`} onKeyDown={onKeyDown}>
      <KpiStrip
        ctx={ctx}
        yearControl={
          <YearControl
            year={shownYear}
            status={yearStatus}
            playing={playing}
            onYear={act.setYear}
            onPlay={togglePlay}
          />
        }
      />
      <div
        className={`sf-stage${panelOpen ? '' : ' is-wide'}${lens ? ` is-lens lens-${lens}` : ''} sheet-${sheet}`}
        ref={stageRef}
      >
        <div className="sf-controls">
          <div className="sf-views">
            <CtlLabel
              label="View"
              section="views"
              tip="Map shades neighborhoods on the map. Tier compares the chain tiers side by side, Makeup places neighborhoods by what their restaurants are, and Change shows how chain share moved from 2022 to 2026."
            />
            <div className="sf-seg" role="group" aria-label="View">
              {LENSES.map((l) => (
                <button
                  key={l.key}
                  type="button"
                  aria-pressed={(lens ?? 'map') === l.key}
                  onClick={() => set({ lens: l.key === 'map' ? null : l.key })}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
          {/* The Change view colors by rise and fall, not by the map's shading, so it has nothing to choose or filter */}
          {lens !== 'change' && (
            <>
              <ModeSwitch
                shareOnly={lens === 'tiers'}
                mode={mode}
                onChange={act.setMode}
                simKind={simKind}
                onSimKind={act.setSimKind}
              />
              <Legend
                ctx={ctx}
                filter={filter}
                onFilter={(next) => set({ f: [...next].sort().join(',') || null }, true)}
                onPreview={setPreview}
              />
            </>
          )}
        </div>
        {lens ? (
          <>
            <section
              className="sf-lens"
              aria-label={LENSES.find((l) => l.key === lens)?.label}
              style={{
                paddingTop: mobile ? 106 : 16,
                paddingRight: pad.right - (mobile ? 0 : 4),
                paddingBottom: mobile ? 72 : 16,
                paddingLeft: pad.left,
              }}
            >
              {chips}
              {lens === 'tiers' && (
                <TierGrid
                  ctx={ctx}
                  active={activeClasses}
                />
              )}
              {lens === 'makeup' && <MakeupPlot ctx={ctx} active={activeClasses} />}
              {lens === 'change' && <ChangePlot ctx={ctx} active={null} />}
            </section>
            <ScrollHint key={lens} />
          </>
        ) : (
          <MapView
            data={data}
            classes={classes}
            activeClasses={activeClasses}
            describe={describe}
            selId={sel?.id ?? null}
            cmpId={cmp?.id ?? null}
            thirdId={third?.id ?? null}
            hoverId={hoverId}
            onHover={setHover}
            onSelect={act.select}
            brands={brands}
            focusKey={focus.key}
            focusBounds={focus.bounds}
            pad={pad}
            roomy={!mobile}
            places={tabNow === 'restaurants' && !cmp ? listed : undefined}
            thin={!sel}
            pin={tabNow === 'restaurants' && !cmp ? pin : null}
            focusBoro={boro?.key ?? null}
            onBoro={(key) =>
              replacing !== null || picking || pickingThird || cmp
                ? act.pickBoro(key)
                : act.setBoro(boro?.key === key ? null : key)
            }
          />
        )}
        {!lens && chips}
        <aside
          className={`sf-panel${panelOpen ? '' : ' is-closed'}`}
          aria-label={`Details: ${title}`}
        >
          <button
            type="button"
            className="sf-panel-toggle"
            onClick={() => setPanelOpen((o) => !o)}
            aria-expanded={panelOpen}
            aria-label={panelOpen ? 'Collapse the details panel' : 'Open the details panel'}
            title={panelOpen ? 'Collapse panel' : 'Open panel'}
          >
            <Icon name="chevron" size={16} />
          </button>
          <button
            type="button"
            className="sf-sheet-handle"
            aria-expanded={sheet !== 'peek'}
            aria-label={
              sheet === 'full' ? `Lower the details for ${title}` : `Raise the details for ${title}`
            }
            onPointerDown={(e) => (drag.current = e.clientY)}
            onPointerUp={(e) => {
              const dy = drag.current === null ? 0 : e.clientY - drag.current;
              drag.current = null;
              if (dy < -30) stepSheet(1);
              else if (dy > 30) stepSheet(-1);
              else setSheet((s) => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek'));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSheet((s) => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek'));
              }
            }}
          >
            <i aria-hidden="true" />
            <span>{title}</span>
            <span className="sf-sheet-hint">
              {sheet === 'peek' ? 'Show details' : sheet === 'half' ? 'Expand' : 'Show map'}
            </span>
          </button>
          <div className="sf-panel-inner" inert={mobile ? false : !panelOpen}>
            <PanelContent ctx={ctx} />
          </div>
        </aside>
        <p className="sf-sr" role="status" aria-live="polite">
          Showing {title}
        </p>
      </div>
    </main>
  );
}

function ExplorerSkeleton() {
  return (
    <div className="sf-explorer" aria-busy="true">
      <KpiSkeleton />
      <div className="sf-stage">
        <div className="sf-map is-loading">
          <LoadingMark label="Loading the map and 30,000 restaurants" />
        </div>
        <aside className="sf-panel" aria-hidden="true">
          <div className="sf-panel-inner">
            <PanelSkeleton />
          </div>
        </aside>
      </div>
    </div>
  );
}

function ErrorState({ message, retry }: { message: string; retry: () => void }) {
  return (
    <main className="sf-page">
      <div className="sf-error" role="alert">
        <h1>The data did not load</h1>
        <p>{message}</p>
        <p>
          The app reads its data files from this site. If you are offline they cannot be fetched.
        </p>
        <button type="button" className="sf-btn is-primary is-large" onClick={retry}>
          Try again
        </button>
      </div>
    </main>
  );
}

// The section links: an icon each. The name unrolls beside the icon on hover or focus, and stays open on the page you are on,
// as a label that unrolls. The underline of the open page grows in with transform only.
const SECTIONS = [
  { view: 'map', icon: 'pin', label: 'Map' },
  { view: 'story', icon: 'findings', label: 'Findings' },
  { view: 'method', icon: 'method', label: 'Methodology' },
] as const;
function SectionNav({ view, href }: { view: string; href: (p: Patch) => string }) {
  return (
    <nav aria-label="Sections">
      {SECTIONS.map((s) => (
        <StateLink
          key={s.view}
          to={href({ v: s.view })}
          aria-current={view === s.view ? 'page' : undefined}
        >
          <Icon name={s.icon} size={s.view === 'method' ? 21.6 : 24} />
          <span className="sf-nav-label">
            <span>{s.label}</span>
          </span>
        </StateLink>
      ))}
    </nav>
  );
}

function SameificationApp() {
  const [state, retry] = useData();
  const [wave, setWave] = useState(0); // counts clicks on the logo
  const { sp, set, href, view, oldView } = useUrl();
  const navigate = useNavigate();
  // A link from before the pages had their own paths (?v=map) is moved to the matching path, keeping the rest of its query
  useEffect(() => {
    if (!oldView) return;
    const rest = new URLSearchParams(sp);
    rest.delete('v');
    const page = { map: 'map', story: 'findings', method: 'methodology', home: '' }[oldView];
    navigate(`/${page}${rest.size ? `?${rest}` : ''}`, { replace: true });
  }, [oldView, sp, navigate]);
  const searchRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<((id: string) => boolean) | null>(null);
  const data = state.status === 'ready' ? state.data : null;
  // Moving between pages is one scene, not a cut. The page being left stays mounted for the length of the move, then goes.
  // The state is set during render so the first painted frame of the arriving page is already the start of its entrance.
  const [lastView, setLastView] = useState(view);
  const [move, setMove] = useState<{ from: string; to: string } | null>(null);
  if (view !== lastView) {
    setLastView(view);
    setMove({ from: lastView, to: view });
  }
  useEffect(() => {
    if (!move) return;
    const t = window.setTimeout(() => setMove(null), 700);
    return () => window.clearTimeout(t);
  }, [move]);
  const toMap = move?.to === 'map'; // the explorer arrives: map and panels slide into place
  const homeLeaving = move?.from === 'home';
  const methodLeaving = move?.from === 'method';
  const showHome = (view === 'home' && state.status !== 'error') || homeLeaving;
  const showMethod = view === 'method' || methodLeaving;
  const storyLeaving = move?.from === 'story';
  const showStory = view === 'story' || storyLeaving;
  useEffect(() => {
    const names: Record<string, string> = {
      home: 'Same-ification NYC',
      map: 'Map · Same-ification NYC',
      method: 'Methodology · Same-ification NYC',
      story: 'Findings · Same-ification NYC',
    };
    const before = document.title;
    document.title = names[view];
    return () => {
      document.title = before;
    };
  }, [view]);
  // The tab icon is the logo while this app is open; the page's own icon comes back when it closes
  useEffect(() => {
    let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
    const made = !link;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    const before = { href: link.getAttribute('href'), type: link.getAttribute('type') };
    link.type = 'image/svg+xml';
    link.href = `${import.meta.env.BASE_URL}sameification-icon.svg`;
    return () => {
      if (made) link.remove();
      else {
        if (before.href) link.setAttribute('href', before.href);
        if (before.type) link.setAttribute('type', before.type);
      }
    };
  }, []);

  useEffect(() => installBounce(), []);

  return (
    <div className="sf">
      <a className="sf-skip" href="#sf-main">
        Skip to content
      </a>
      <header className="sf-top">
        <StateLink
          to={href({})}
          className="sf-brand"
          aria-label="Same-ification NYC, home"
          onNavigate={() => setWave((n) => n + 1)}
        >
          {/* A new key on each click restarts the wave, even in the middle of the last one */}
          <LogoMark key={wave} className={`sf-brand-mark${wave ? ' is-waving' : ''}`} />
          <b>
            Same-ification <span>NYC</span>
          </b>
        </StateLink>
        <SectionNav view={view} href={href} />
        <div className={`sf-top-tools${view === 'map' && toMap ? ' is-entering' : ''}`}>
          {view === 'map' && <Tutorial />}
          {view === 'map' && (
            <Search
              data={data}
              inputRef={searchRef}
              onNbhd={(id) => {
                if (replaceRef.current?.(id)) return; // a slot of the comparison is being swapped: the search fills it
                // With restaurants on the map, a searched neighborhood is picked the way a click on the map picks it:
                // the restaurants stay and the map zooms to the neighborhood
                if ((sp.get('q') ?? '').split('|').some(Boolean)) {
                  set({ n: id, boro: null });
                  return;
                }
                // While comparing, a searched neighborhood becomes the second one instead of replacing the first
                const first = sp.get('n');
                const comparing = first && (sp.get('cmp') || sp.get('c'));
                if (first && first !== id && comparing) {
                  if (id === sp.get('c') || id === sp.get('d'))
                    set({ cmp: null, q: null, tab: null });
                  else if (sp.get('cmp') === '2' || sp.get('d'))
                    set({ d: id, cmp: null, q: null, tab: null });
                  else set({ c: id, cmp: null, q: null, tab: null });
                } else set({ n: id, c: null, d: null, cmp: null, boro: null, q: null, tab: null });
              }}
              onBrand={(name) => {
                const now = (sp.get('q') ?? '').split('|').filter((x) => x && x !== name);
                set({ q: [...now.slice(-2), name].join('|') });
              }}
            />
          )}
        </div>
      </header>
      <div id="sf-main" className="sf-main">
        {showHome && (
          <div
            className={
              homeLeaving ? `sf-leaving${move?.to === 'map' ? '' : ' is-quick'}` : 'sf-home'
            }
            aria-hidden={homeLeaving || undefined}
            inert={homeLeaving}
          >
            <Landing data={data} href={href} />
          </div>
        )}
        {showMethod && (
          <div
            className={methodLeaving ? 'sf-leaving is-quick' : 'sf-home'}
            aria-hidden={methodLeaving || undefined}
            inert={methodLeaving}
          >
            <Methodology
              data={data}
              mapHref={href({ v: 'map' })}
              entering={move?.to === 'method'}
            />
          </div>
        )}
        {showStory && (
          <div
            className={storyLeaving ? 'sf-leaving is-quick' : 'sf-home'}
            aria-hidden={storyLeaving || undefined}
            inert={storyLeaving}
          >
            <Story data={data} href={href} entering={move?.to === 'story'} />
          </div>
        )}
        {view === 'method' || view === 'story' ? null : state.status === 'error' ? (
          <ErrorState message={state.message} retry={retry} />
        ) : view === 'map' ? (
          data ? (
            <Explorer data={data} searchRef={searchRef} replaceRef={replaceRef} entering={toMap} />
          ) : (
            <ExplorerSkeleton />
          )
        ) : null}
      </div>
    </div>
  );
}

export const Week13 = SameificationApp;
