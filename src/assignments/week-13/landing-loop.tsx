// The landing page's story: two fast-growing chains, March 2022 against September 2026, pins popping onto the city map.
import { useEffect, useMemo, useState } from 'react';
import { csvParse } from 'd3';
import { num, projectLonLat } from './data';
import type { Data } from './data';

const BASE = `${import.meta.env.BASE_URL}data/`;

// The two stories. `keys` are the cleaned brand names, which differ a little between the two snapshot files.
const STORIES = [
  { keys: ['Blank Street', 'Blank Street Coffee'], plural: 'Blank Street Coffees', cls: 'a' },
  { keys: ['7th Street Burger'], plural: '7th Street Burgers', cls: 'b' },
  { keys: ['Luckin Coffee'], plural: 'Luckin Coffees', cls: 'c' },
] as const;

interface Pin {
  id: string;
  s: number; // index into STORIES
  x: number;
  y: number;
  from: boolean; // open in March 2022
  to: boolean; // open in the 2026 file
  at: number; // 0-1: when in the growth phase it appears (or, for a place that closed, disappears)
  opened?: string; // date of the first inspection on record, the stand-in for an opening date
}

// A fixed scatter so the same pin always lands at the same moment
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
};

// Timeline of one play, in milliseconds
const T_FADE_IN = 600;
const T_HOLD_2022 = 2100; // 0.6 s fade-in, then 1.5 s on the 2022 map before anything grows
const T_GROW = 8100; // growth ends here, and the 2026 line is written
const T_END = T_GROW + 1900; // it plays once and stops here, on the 2026 map
const WRITE_START = 350; // the opening line is written word by word: first word after this many ms, then one every WRITE_STEP
const WRITE_STEP = 170;
const WRITE_FADE = 160;
const FIRST_STEP = 75; // the opening line (shown after Replay) is written faster
const FIRST_FADE = 100;
const COUNT_DOWN = 900; // after Replay, the numbers count down from their 2026 values to their 2022 values over this long
// The lead-in changes to the 2026 line while the last numbers are still counting. Its words are written so that the last one lands exactly as growth ends (T_GROW), when the final number settles.
const LEAD_2026 = 'In September 2026, there were';
const T_SWITCH = T_GROW - (WRITE_START + (LEAD_2026.split(' ').length - 1) * WRITE_STEP + WRITE_FADE);
const GROWTH = 6; // how steep the exponential is; 0 would be an even pace
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const popScale = (v: number) => {
  // 0 -> 1 with a small overshoot, so a pin lands rather than just appears
  const c = 1.9;
  return v <= 0 ? 0 : v >= 1 ? 1 : 1 + (c + 1) * (v - 1) ** 3 + c * (v - 1) ** 2;
};

function usePins(data: Data): Pin[] | null {
  const [pins, setPins] = useState<Pin[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = (file: string) => fetch(BASE + file).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status))))).then((t) => csvParse(t));
    Promise.all([load('snapshots/2022-03/restaurants.csv'), load('restaurants.csv'), load('stats/landing_first_seen.csv').catch(() => [])]).then(
      ([old, now, dates]) => {
        const openedOn = new Map(dates.map((r) => [r.camis, r.first_seen ?? '']));
        if (!alive) return;
        const mine = (r: Record<string, string | undefined>) => STORIES.findIndex((s) => (s.keys as readonly string[]).includes(r.brand?.trim() ?? ''));
        const make = (r: Record<string, string | undefined>, which: 'from' | 'to'): Pin | null => {
          const s = mine(r);
          const xy = r.camis ? projectLonLat(data, Number(r.lon), Number(r.lat)) : null;
          if (s < 0 || !xy) return null;
          return { id: `${which}:${r.camis}`, s, x: xy[0], y: xy[1], from: which === 'from', to: which === 'to', at: hash(`${which}:${r.camis}`), opened: which === 'to' ? openedOn.get(r.camis ?? '') : undefined };
        };
        const before = old.map((r) => make(r, 'from')).filter((p): p is Pin => !!p);
        const after = now.map((r) => make(r, 'to')).filter((p): p is Pin => !!p);
        // A shop is often re-registered under a new inspection ID, so the same place is matched by brand and position, not by ID
        const SAME = 8; // map units, about 400 m
        const taken = new Set<Pin>();
        for (const o of before) {
          let best: Pin | null = null;
          let bd = SAME;
          for (const n of after) {
            if (n.s !== o.s || taken.has(n)) continue;
            const d = Math.hypot(n.x - o.x, n.y - o.y);
            if (d < bd) {
              best = n;
              bd = d;
            }
          }
          if (best) {
            taken.add(best);
            best.from = true;
            o.to = true; // same place: marked on the 2022 pin only so it is not drawn twice
          }
        }
        const list = [...before.filter((p) => !p.to), ...after.filter((p) => !p.from || taken.has(p))];
        const out = new Map(list.map((p) => [p.id, p]));
        // Each chain's new places arrive in the order they opened (first inspection on record), spaced by rank on an exponential:
        // slow at first, then faster. A 2022 pin with no 2026 match simply stays where it is.
        for (let s = 0; s < STORIES.length; s++) {
          const fresh = list.filter((p) => p.s === s && p.to && !p.from);
          const dated = fresh.filter((p) => p.opened).sort((a, b) => (a.opened ?? '').localeCompare(b.opened ?? ''));
          const group = [...dated, ...fresh.filter((p) => !p.opened)]; // undated new places go last
          group.forEach((p, i) => (p.at = Math.log(1 + ((i + 0.5) / group.length) * (Math.exp(GROWTH) - 1)) / GROWTH));
        }
        setPins([...out.values()]);
      },
      () => alive && setPins(null),
    );
    return () => {
      alive = false;
    };
  }, [data]);
  return pins;
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function LandingLoop({ data }: { data: Data }) {
  const pins = usePins(data);
  const frozen = useMemo(() => Number(new URLSearchParams(window.location.search).get('loopT')), []); // ?loopT=5000 holds the loop at that moment, for review
  const [t, setT] = useState(frozen || 0);
  const [run, setRun] = useState(0); // bumped by Replay
  const [drop, setDrop] = useState(1); // after Replay: 0 to 1 as the numbers count back down to their 2022 values (1 = not counting)
  const still = useMemo(() => reduced(), []);

  // Frame the pins, not the whole city: that is where the story is. The neighborhood shapes bleed past the edges.
  const box = useMemo(() => {
    if (!pins?.length) return '0 0 1000 1000';
    const xs = pins.map((p) => p.x);
    const ys = pins.map((p) => p.y);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    const side = Math.max(x1 - x0, y1 - y0) * 1.5;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    return `${cx - side / 2} ${cy - side / 2} ${side} ${side}`;
  }, [pins]);

  useEffect(() => {
    if (still || !pins || frozen) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const el = Math.min(now - t0, T_END);
      setT(el);
      if (el < T_END) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [still, pins, frozen, run]);

  const grow = still ? 1 : clamp((t - T_HOLD_2022) / (T_GROW - T_HOLD_2022));
  const fade = still ? 1 : clamp(t / T_FADE_IN);
  const done = still || t >= T_END;
  const stage = grow >= 1 ? 2026 : grow > 0 ? 0 : 2022;

  // A pin's presence: 1 while it should be on the map. New ones arrive when the growth passes their moment; closed ones leave the same way.
  const state = useMemo(() => {
    return (p: Pin) => {
      const span = 0.1; // how much of the growth phase one pin's pop takes
      const v = clamp((grow - p.at * (1 - span)) / span);
      if (p.from && p.to) return { on: 1, scale: 1, ring: 0 };
      if (p.to) return { on: v > 0 ? 1 : 0, scale: popScale(v), ring: v > 0 && v < 1 ? v : 0 };
      return { on: 1, scale: 1, ring: 0 }; // no 2026 match: the pin stays, nothing on the map ever fades away
    };
  }, [grow]);

  // How many places have appeared since March 2022, and the totals at each end
  const added = STORIES.map((_, s) => (pins ? pins.filter((p) => p.s === s && p.to && !p.from && state(p).on > 0.5).length : 0));
  const fresh = STORIES.map((_, s) => (pins ? pins.filter((p) => p.s === s && p.to && !p.from).length : 0));
  const final = STORIES.map((_, s) => (pins ? pins.filter((p) => p.s === s && p.to).length : 0));
  const start = STORIES.map((_, s) => (pins ? pins.filter((p) => p.s === s && p.from).length : 0));

  // One place per line, so the numbers stack: the lead-in, then each chain, the last line carrying the ending
  const pair = (n: number[], end: string) => (
    <span>
      {STORIES.map((st, i) => {
        const last = i === STORIES.length - 1;
        return (
          <span key={st.cls} className="sf-loop-row">
            <Count cls={st.cls} n={n[i]} label={st.plural} />
            {last ? end : i === STORIES.length - 2 ? ', and' : ','}
          </span>
        );
      })}
    </span>
  );
  // `written` is the time in ms into the lead-in: its words appear one at a time, like writing. The list of chains below it never
  // fades or remounts; it is always on the page, and only the numbers change.
  const line = (lead: string, n: number[], end: string, key: string, written?: number) => {
    const words = lead.split(' ');
    const step = key === 'in' ? FIRST_STEP : WRITE_STEP;
    const fadeMs = key === 'in' ? FIRST_FADE : WRITE_FADE;
    return (
      <span className="sf-loop-when-line">
        {written === undefined ? (
          <span className="sf-loop-when" key={key}>
            {lead}
          </span>
        ) : (
          <span className="sf-loop-when is-written" key={key}>
            {words.map((w, i) => {
              const v = clamp((written - (key === 'in' ? 150 : WRITE_START) - i * step) / fadeMs);
              return (
                <span key={i} style={{ opacity: v, transform: `translateY(${((1 - v) * 4).toFixed(2)}px)` }}>
                  {w}
                  {i < words.length - 1 ? ' ' : ''}
                </span>
              );
            })}
          </span>
        )}
        {pair(n, end)}
      </span>
    );
  };
  // Under "Then came:" each number starts at its March 2022 value and counts up to its 2026 value as the new pins land
  const running = STORIES.map((_, i) => start[i] + Math.round(((final[i] - start[i]) * added[i]) / Math.max(1, fresh[i])));
  const shownStart = start.map((v, i) => (drop < 1 ? v + Math.round((final[i] - v) * (1 - drop)) : v));
  const sentence = stage === 2026 || (stage === 0 && t >= T_SWITCH) ? line(LEAD_2026, stage === 2026 ? final : running, '.', 'by', t - T_SWITCH) : stage === 0 ? line('Then came:', running, '.', 'since', t - T_HOLD_2022) : line('In March 2022, there were', shownStart, '.', 'in', still || run === 0 ? 99999 : t); // the first line is written only after Replay; on first load it is simply there

  return (
    <div className="sf-loop" role="img" aria-label={`Between March 2022 and September 2026, Blank Street Coffee grew from ${start[0]} to ${final[0]} locations, 7th Street Burger from ${start[1]} to ${final[1]}, and Luckin Coffee from ${start[2]} to ${final[2]}.`}>
      <svg className="sf-loop-svg" viewBox={box} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g className="sf-loop-shapes">
          {data.nbhds.map((n) => (
            <path key={n.id} d={n.path} />
          ))}
        </g>
        <g style={{ opacity: fade }}>
          {pins?.map((p) => {
            const s = state(p);
            if (s.on <= 0.001) return null;
            return (
              <g key={p.id} className={`sf-loop-pin ${STORIES[p.s].cls}`} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`} style={{ opacity: s.on }}>
                {s.ring > 0 && <circle className="sf-loop-ring" r={7 + s.ring * 26} style={{ opacity: (1 - s.ring) * 0.55 }} />}
                <circle r={7 * s.scale} />
              </g>
            );
          })}
        </g>
      </svg>
      {pins && (
      <div className="sf-loop-card">
        {still ? (
          <>
            <p className="sf-loop-line">{line('In March 2022, there were', start, '.', 'in')}</p>
            <p className="sf-loop-line">{line('In September 2026, there were', final, '.', 'by')}</p>
          </>
        ) : (
          <p className="sf-loop-line">{sentence}</p>
        )}
        {!still && (
          <button type="button" className="sf-loop-replay" aria-label="Replay" title="Replay" onClick={() => {
              setT(0);
              setRun((r) => r + 1);
              const t0 = performance.now();
              const step = (now: number) => {
                const p = clamp((now - t0) / COUNT_DOWN);
                setDrop(1 - (1 - p) ** 2);
                if (p < 1) requestAnimationFrame(step);
              };
              setDrop(0);
              requestAnimationFrame(step);
            }} style={{ opacity: done ? 1 : 0 }} disabled={!done} tabIndex={done ? 0 : -1}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
          </button>
        )}
      </div>
      )}
    </div>
  );
}

function Count({ n, label, cls }: { n: number; label: string; cls: string }) {
  return (
    <span className="sf-loop-count">
      <i className={`sf-loop-swatch ${cls}`} />
      <b>{num(n)}</b> {label}
    </span>
  );
}
