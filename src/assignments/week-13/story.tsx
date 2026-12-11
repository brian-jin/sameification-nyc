// The Story page: the idea behind the project and what the numbers show, told in six steps.
// The text scrolls on the left; the picture on the right stays put and changes to match the step in view.
// A step becomes the current one when it crosses the middle of the page (an IntersectionObserver on the page's own scroll box).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { csvParse } from 'd3';
import { BOROS, MIN_RESTAURANTS, TIERS, YEARS, SNAPSHOT_YEARS, boroLabel, changeSummary, classOf, makeBreaks, num, score, useTimeline, useYearData } from './data';
import { SIG_STEPS, SIG_VIEWBOX } from './signature';
import type { Data, Nbhd, Tier, Timeline } from './data';
import { MapView } from './MapView';
import { Cutlery, StateLink, useMedia, useUrl } from './ui';
import { COMPACT_QUERY } from './mobile';
import type { Patch } from './ui';

const TIGHT_PAD = { top: 0, right: 0, bottom: 0, left: 0 }; // the map fills its card
const noop = () => {};
const pts = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;
const BRANDS_URL = `${import.meta.env.BASE_URL}data/stats/temporal_brand_change.csv`;
const BRANDS_MINI_URL = `${import.meta.env.BASE_URL}data/stats/temporal_brand_change_mini.csv`;

interface BrandRow {
  key: string;
  label: string;
  was: number;
  now: number;
  tier: string; // the size of chain it is in 2026: mini, mid or big
}
let brandCache: Promise<BrandRow[]> | null = null;
function loadBrandChange(): Promise<BrandRow[]> {
  const parse = (t: string): BrandRow[] => csvParse(t).map((r) => ({ key: r.brand_key ?? '', label: r.label ?? '', was: Number(r.locations_2022), now: Number(r.locations_2026), tier: r.tier_2026 ?? '' }));
  const get = (url: string) =>
    fetch(url).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.text();
    });
  // The main file lists chains with 10 or more locations in a year. The mini chains (3 to 9) are in a second file, so the graph can show them too.
  brandCache ??= Promise.all([get(BRANDS_URL), get(BRANDS_MINI_URL)])
    .then(([main, mini]) => {
      const rows = parse(main);
      const have = new Set(rows.map((r) => r.key));
      return [...rows, ...parse(mini).filter((r) => !have.has(r.key))];
    })
    .catch((e) => {
      brandCache = null;
      throw e;
    });
  return brandCache;
}
function useBrandChange(): BrandRow[] | null {
  const [rows, setRows] = useState<BrandRow[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadBrandChange().then(
      (r) => alive && setRows(r),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);
  return rows;
}

/* ---------- The pictures ---------- */

const VW = 560;
const VH = 440;

function ChainMap({ data }: { data: Data }) {
  const map = useMemo(() => {
    const breaks = makeBreaks(data.ranked.map((n) => n.chainShare));
    return { breaks, classes: new Map(data.ranked.map((n) => [n.id, classOf(n.chainShare, breaks)])) };
  }, [data]);
  const b = map.breaks.map((x) => Math.round(x * 100));
  return (
    <figure className="sf-vis-map" aria-label="Map of New York City neighborhoods shaded by the share of restaurants that are chains">
      <MapView data={data} classes={map.classes} activeClasses={null} describe={() => ''} selId={null} cmpId={null} hoverId={null} onHover={noop} onSelect={noop} brands={[]} focusKey="story" focusBounds={data.bounds} pad={TIGHT_PAD} interactive={false} />
      <p className="sf-vis-hero">
        <b>{pts(data.city.chainShare)}</b>
        <span>
          of New York City
          <br />
          restaurants are chains.
          <br />
          (2026)
        </span>
      </p>
      <figcaption className="sf-landing-key is-low">
        <p>Share of restaurants that are chains</p>
        <ol>
          {[`Under ${b[0]}%`, `${b[0]} to ${b[1]}%`, `${b[1]} to ${b[2]}%`, `${b[2]} to ${b[3]}%`, `${b[3]}% or more`].map((label, i) => (
            <li key={label}>
              <i className={`sf-chip c${i}`} />
              {label}
            </li>
          ))}
          <li>
            <i className="sf-chip is-nodata" />
            Under {MIN_RESTAURANTS} restaurants
          </li>
        </ol>
        {/* The compact layout's key: the same bands in a row, as in the map's own legend */}
        <ol className="sf-key-short" aria-hidden="true">
          {[`<${b[0]}%`, `${b[0]}\u2013${b[1]}%`, `${b[1]}\u2013${b[2]}%`, `${b[2]}\u2013${b[3]}%`, `${b[3]}%+`].map((label, i) => (
            <li key={label}>
              <i className={`sf-chip c${i}`} />
              {label}
            </li>
          ))}
        </ol>
        <p className="sf-key-nodata" aria-hidden="true">
          <i className="sf-chip is-nodata" />
          Under {MIN_RESTAURANTS} restaurants
        </p>
      </figcaption>
    </figure>
  );
}

// Chain share of all restaurants, by year, split by chain size. Only the two snapshot years are measured; the others are estimates.
const CH = 500;
function ShareByYear({ data, timeline, on }: { data: Data; timeline: Timeline | null; on: boolean }) {
  const L = 44;
  const R = 16;
  const T = 24;
  const B = 56;
  const plotW = VW - L - R;
  const plotH = CH - T - B;
  const top = 0.25;
  const y = (v: number) => T + plotH - (v / top) * plotH;
  const slot = plotW / YEARS.length;
  const barW = slot * 0.62;
  const kpi = data.kpi.get('nyc:chain_penetration');
  const [hov, setHov] = useState<{ year: number; k: string; value: number } | null>(null);
  const [leg, setLeg] = useState<string | null>(null);
  const [pin, setPin] = useState<string | null>(null);
  // Hovering a segment or a legend item lightens every other tier across the whole chart
  const active = hov?.k ?? leg ?? pin;
  const tierKpi = (k: string) => data.kpi.get(`nyc:${k}`);
  const tierVal = (year: number, k: string, r: { mini: number; mid: number; big: number }) => {
    const kk = tierKpi(`${k}_share`);
    return kk ? (year === 2022 ? kk.v2022 : kk.v2026) : r[k as 'mini' | 'mid' | 'big'];
  };
  const rows = YEARS.map((year, i) => {
    const t = timeline?.tiers[i];
    const open = timeline?.open[i] ?? 0;
    if (!t || !open) return null;
    const mini = t.mini_chain / open;
    const mid = t.chain / open;
    const big = t.big_chain / open;
    return { year, mini, mid, big, total: mini + mid + big };
  });
  const first = rows[YEARS.indexOf(2022)];
  const last = rows[YEARS.length - 1];
  const shown = (r: NonNullable<(typeof rows)[number]>) => (r.year === 2022 && kpi ? kpi.v2022 : r.year === YEARS[YEARS.length - 1] && kpi ? kpi.v2026 : r.total);
  return (
    <div className="sf-chart">
      <ChartKey
        label="Size of chain"
        value={pin}
        items={sizeKey('size')}
        onPick={(k) => setPin(k === null || pin === k ? null : k)}
        onHover={setLeg}
      />
      <svg className="sf-vis-svg" preserveAspectRatio="xMidYMin meet" viewBox={`0 0 ${VW} ${CH}`} role="img" aria-label={`Stacked columns of the share of restaurants that are chains each year from 2019 to 2026. ${kpi ? `It was ${pts(kpi.v2022)} in 2022 and ${pts(kpi.v2026)} in 2026.` : ''}`}>
      {[0, 0.1, 0.2].map((v) => (
        <g key={v}>
          <line x1={L} x2={VW - R} y1={y(v)} y2={y(v)} className="sf-vis-grid" />
          <text x={L - 8} y={y(v) + 4} textAnchor="end" className="sf-vis-tick">
            {Math.round(v * 100)}%
          </text>
        </g>
      ))}
      {rows.map((r, i) => {
        if (!r) return null;
        const x = L + slot * i + (slot - barW) / 2;
        const real = SNAPSHOT_YEARS.has(r.year);
        const parts = [
          { k: 'big', v: r.big, fill: TIERS[3].token },
          { k: 'mid', v: r.mid, fill: TIERS[2].token },
          { k: 'mini', v: r.mini, fill: TIERS[1].token },
        ];
        let acc = 0;
        return (
          <g key={r.year} className="sf-vis-col" style={{ ['--i' as string]: i }} data-on={on ? '1' : '0'} opacity={real ? 1 : 0.3}>
            {parts.map((p) => {
              const y0 = y(acc);
              acc += p.v;
              // The two measured years use the figures from the inspection files; the others are estimates
              const k = real ? tierKpi(`${p.k}_share`) : undefined;
              const val = k ? (r.year === 2022 ? k.v2022 : k.v2026) : p.v;
              const top = y(acc);
              const dim = active !== null && active !== p.k;
              return <rect key={p.k} className="sf-vis-seg" x={x} y={top} width={barW} height={Math.max(0, y0 - top)} fill={p.fill} opacity={dim ? 0.3 : 1} onClick={() => setPin(pin === p.k ? null : p.k)} onMouseEnter={() => setHov({ year: r.year, k: p.k, value: val })} onMouseLeave={() => setHov(null)} />;
            })}
            <text x={x + barW / 2} y={CH - B + 20} textAnchor="middle" className={`sf-vis-tick${real ? ' is-strong' : ''}`}>
              {r.year}
            </text>
            {(real || hov?.year === r.year) && (
              <text key={`${active ?? 'all'}-${hov?.year === r.year ? 'h' : 'n'}`} x={x + barW / 2} y={y(r.total) - 8} textAnchor="middle" className="sf-vis-value sf-vis-swap">
                {hov?.year === r.year ? pts(hov.value) : active ? pts(tierVal(r.year, active, r)) : pts(shown(r))}
              </text>
            )}
          </g>
        );
      })}
      {first && last && (
        <text x={VW - R} y={CH - 10} textAnchor="end" className="sf-vis-note">
          Lighter columns are estimated from inspection dates
        </text>
      )}
    </svg>
    </div>
  );
}

// Title and one line on how to use each graph. The map and the receipt have none.
// In the compact layout the three bar charts trim the empty margins of their drawing, so the bars and labels come out larger
const cropBox = (compact: boolean, h: number, l = 16, r = 28) => (compact ? `${l} 0 ${VW - l - r} ${h}` : `0 0 ${VW} ${h}`);

const VIS_HEADS: Record<string, { title: string; sub?: string }> = {
  limits: { title: 'Where the numbers come from' },
  share: { title: 'Chain share of restaurants by year', sub: 'Hover or click a size of chain, in the bars or the legend, to compare it across years.' },
  boroughs: { title: 'Chain share by borough, 2022 and 2026', sub: 'Hover a circle to see its share.' },
  inside: { title: 'Neighborhoods that gained, lost or held chain share', sub: 'Hover or click a bar or a legend item to see each borough’s percentages.' },
  brands: { title: 'Locations added, 2022 to 2026', sub: 'Click a legend item to show only that size of chain.' },
  closeup: { title: 'Chain share in two neighborhoods', sub: 'Pick a neighborhood in each menu. Hover or click a size of chain to compare it in both.' },
  alike: { title: 'What a similarity score looks like', sub: 'Each column is a chain, darker for more locations. A green tie means both have it.' },
};

function BrandGrowth({ rows, on }: { rows: BrandRow[] | null; on: boolean }) {
  const compact = useMedia(COMPACT_QUERY);
  type Pick = 'mini' | 'mid' | 'big';
  // Click a legend item to show only that size of chain. The rows of the other sizes slide away and more of the chosen size slide in.
  // The first view has no mini chains in it, because they add few locations; they are one click away.
  const [pick, setPick] = useState<Pick | null>(null);
  const isBig = (r: BrandRow) => r.tier === 'big';
  const N = 8;
  const { all, lists } = useMemo(() => {
    const sorted = rows ? [...rows].sort((a, b) => b.now - b.was - (a.now - a.was)) : [];
    const lists: Record<'all' | Pick, BrandRow[]> = {
      all: sorted.slice(0, N),
      mini: sorted.filter((r) => r.tier === 'mini').slice(0, N),
      mid: sorted.filter((r) => r.tier === 'mid').slice(0, N),
      big: sorted.filter(isBig).slice(0, N),
    };
    const seen = new Map<string, BrandRow>();
    for (const l of Object.values(lists)) for (const r of l) seen.set(r.key, r);
    return { all: [...seen.values()], lists };
  }, [rows]);
  const current = lists[pick ?? 'all'];
  const L = 190;
  const R = 70;
  const rowH = 58;
  const CH = 500;
  const barH = 34;
  const T = 16;
  const max = Math.max(1, ...current.map((r) => r.now - r.was));
  const W = (v: number) => (v / max) * (VW - L - R);
  const smaller = current.filter((r) => !isBig(r)).length;
  const tierWord = (r: BrandRow) => (r.tier === 'big' ? 'big chain' : r.tier === 'mid' ? 'mid-size' : r.tier === 'mini' ? 'mini chain' : '');
  return (
    <div className="sf-chart is-roomy">
      <ChartKey
        label="Size of chain"
        value={pick}
        items={sizeKey('size')}
        onPick={(k) => setPick(k === null || pick === k ? null : (k as Pick))}
      />
      <svg className="sf-vis-svg" preserveAspectRatio="xMidYMin meet" viewBox={cropBox(compact, CH, 30, 4)} role="img" aria-label={`Chains that added the most locations between 2022 and 2026. ${smaller} of the ${current.length} are mini or mid-size chains: ${current.map((r) => `${r.label}, ${tierWord(r)}, from ${r.was} to ${r.now}`).join('; ')}.`}>
      {all.map((r, i) => {
        const idx = current.findIndex((c) => c.key === r.key);
        const shown = idx >= 0;
        const y = T + (shown ? idx : N) * rowH;
        const add = r.now - r.was;
        return (
          <g key={r.key} className="sf-vis-slide" style={{ transform: `translateY(${y}px)`, opacity: shown ? 1 : 0 }} aria-hidden={!shown}>
            <g className="sf-vis-row" style={{ ['--i' as string]: i }} data-on={on ? '1' : '0'}>
              <text x={L - 12} y={barH / 2 + 5} textAnchor="end" className="sf-vis-label">
                {r.label}
              </text>
              <rect x={L} y={0} width={W(add)} height={barH} rx="2" className={`sf-vis-bar is-${r.tier}`} />
              <text x={L + W(add) + 8} y={15} className="sf-vis-value">
                +{add}
              </text>
              <text x={L + W(add) + 8} y={31} className="sf-vis-sub">
                {r.was} to {r.now}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
    </div>
  );
}

// A small dark label drawn inside a chart, above the mark being hovered
type Tip = { x: number; y: number; text: string };
function VisTip({ tip }: { tip: Tip | null }) {
  if (!tip) return null;
  const half = tip.text.length * 4 + 10;
  const cx = Math.min(Math.max(tip.x, half + 4), VW - half - 4);
  return (
    <g className="sf-vis-tip" transform={`translate(${cx}, ${tip.y - 30})`} pointerEvents="none">
      <rect x={-half} y={-16} width={half * 2} height={26} rx="6" />
      <text textAnchor="middle" y={2}>
        {tip.text}
      </text>
    </g>
  );
}

// Chain share by borough, 2022 and 2026: a dot for each year and the gain between them
function BoroughShare({ data, on }: { data: Data; on: boolean }) {
  const compact = useMedia(COMPACT_QUERY);
  const rows = BOROS.map((key) => {
    const k = data.kpi.get(`${key}:chain_penetration`);
    return k ? { key, label: boroLabel(key), was: k.v2022, now: k.v2026 } : null;
  })
    .filter((r): r is { key: string; label: string; was: number; now: number } => r !== null)
    .sort((a, b) => b.now - a.now);
  const [tip, setTip] = useState<Tip | null>(null);
  const city = data.kpi.get('nyc:chain_penetration')?.v2026;
  const L = 118;
  const R = 74;
  const T = 60;
  const rowH = 84;
  const lo = Math.floor(Math.min(...rows.map((r) => r.was), city ?? 1, 0.15) * 20) / 20;
  const hi = Math.ceil(Math.max(...rows.map((r) => r.now), 0.3) * 20) / 20;
  const x = (v: number) => L + ((v - lo) / (hi - lo)) * (VW - L - R);
  const ticks: number[] = [];
  for (let t = lo; t <= hi + 1e-9; t += 0.05) ticks.push(Math.round(t * 100) / 100);
  return (
    <div className="sf-chart is-roomy">
      <ChartKey label="Year" items={[{ k: '2022', text: '2022', ring: 'open' }, { k: '2026', text: '2026', ring: 'filled' }]} />
      <svg className="sf-vis-svg" preserveAspectRatio="xMidYMin meet" viewBox={cropBox(compact, compact ? 492 : 520, 18, 30)} role="img" aria-label={`Share of restaurants that are chains in each borough, 2022 and 2026. ${rows.map((r) => `${r.label}, ${pts(r.was)} to ${pts(r.now)}`).join('; ')}.`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={T - 8} y2={T + rows.length * rowH - 20} className="sf-vis-grid" />
          <text x={x(t)} y={T + rows.length * rowH - 2} textAnchor="middle" className="sf-vis-tick">
            {Math.round(t * 100)}%
          </text>
        </g>
      ))}
      {city !== undefined && (
        <g className="sf-vis-city">
          <line x1={x(city)} x2={x(city)} y1={T - 8} y2={T + rows.length * rowH - 20} />
          <text x={x(city)} y={T - 14} textAnchor="middle">
            City {pts(city)}
          </text>
        </g>
      )}
      {rows.map((r, i) => {
        const y = T + i * rowH + 12;
        return (
          <g key={r.key} className="sf-vis-row" style={{ ['--i' as string]: i }} data-on={on ? '1' : '0'}>
            <text x={L - 14} y={y + 5} textAnchor="end" className="sf-vis-label">
              {r.label}
            </text>
            <line x1={x(r.was)} x2={x(r.now)} y1={y} y2={y} className="sf-vis-span" />
            <circle cx={x(r.was)} cy={y} r="10" className="sf-vis-dot" />
            <circle cx={x(r.now)} cy={y} r="10" className="sf-vis-dot is-real" />
            {/* Larger invisible targets, so the dots are easy to hover */}
            {[
              { v: r.was, year: 2022 },
              { v: r.now, year: 2026 },
            ].map((d) => (
              <circle key={d.year} cx={x(d.v)} cy={y} r="16" className="sf-vis-hit" onMouseEnter={() => setTip({ x: x(d.v), y, text: `${r.label}, ${d.year}: ${pts(d.v)}` })} onMouseLeave={() => setTip(null)} />
            ))}
            <text x={x(Math.max(r.was, r.now)) + 16} y={y + 5} className="sf-vis-value">
              +{((r.now - r.was) * 100).toFixed(1)}
            </text>
          </g>
        );
      })}
      <VisTip tip={tip} />
    </svg>
    </div>
  );
}

// How many neighborhoods in each borough rose and fell between 2022 and 2026
function boroughSplit(data: Data) {
  const out = new Map<string, { up: number; down: number }>();
  for (const key of BOROS) out.set(key, { up: 0, down: 0 });
  for (const [id, r] of data.change) {
    const boro = data.byId.get(id)?.boro;
    const c = boro ? out.get(boro) : undefined;
    if (!c) continue;
    const d = Math.round((r.s26 - r.s22) * 100);
    if (d > 0) c.up++;
    else if (d < 0) c.down++;
  }
  return BOROS.map((key) => ({ key, label: boroLabel(key), ...out.get(key)! }));
}

function BoroughSplit({ data, on }: { data: Data; on: boolean }) {
  const compact = useMedia(COMPACT_QUERY);
  // Fell to the left of a shared zero, rose to the right, and a separate small column for those that stayed the same, all in neighborhood counts.
  const rows = useMemo(() => {
    const by = new Map<string, number[]>(BOROS.map((k) => [k, []]));
    for (const [id, r] of data.change) {
      const boro = data.byId.get(id)?.boro;
      by.get(boro ?? '')?.push(Math.round((r.s26 - r.s22) * 100));
    }
    return BOROS.map((key) => {
      const list = by.get(key) ?? [];
      const up = list.filter((d) => d > 0).length;
      const down = list.filter((d) => d < 0).length;
      return { key, label: boroLabel(key), total: list.length, up, down, same: list.length - up - down };
    }).sort((a, b) => b.up - a.up);
  }, [data]);
  type Kind = 'up' | 'down' | 'same';
  // Hovering or clicking a side (or a legend item) lightens the other side everywhere and turns that side's counts into percentages of the borough
  const [hovKind, setHovKind] = useState<Kind | null>(null);
  const [pin, setPin] = useState<Kind | null>(null);
  const act = hovKind ?? pin;
  const toggle = (k: Kind) => setPin(pin === k ? null : k);
  const T = 24;
  const rowH = 86;
  const barH = 54;
  const CH = 480;
  const cx = 226;
  const maxUp = Math.max(1, ...rows.map((r) => r.up));
  const sameX = VW - 78;
  const sc = (sameX - cx - 62) / maxUp;
  const shown = (r: (typeof rows)[number], k: Kind) => (act === k ? `${Math.round((r[k] / r.total) * 100)}%` : String(r[k]));
  return (
    <div className="sf-chart is-roomy">
      <ChartKey
        label="Change in chain share"
        value={pin}
        items={[
          { k: null, text: 'All' },
          { k: 'down', text: 'Fell', swatch: 'var(--ramp-3)' },
          { k: 'up', text: 'Rose', swatch: 'var(--accent)' },
          { k: 'same', text: 'Stayed the same', swatch: 'var(--line-strong)' },
        ]}
        onPick={(k) => setPin(k === null || pin === k ? null : (k as Kind))}
        onHover={(k) => setHovKind(k as Kind | null)}
      />
      <svg className="sf-vis-svg" preserveAspectRatio="xMidYMin meet" viewBox={cropBox(compact, CH, 16, 26)} role="img" aria-label={`Neighborhoods where chain share rose or fell between 2022 and 2026, by borough. ${rows.map((r) => `${r.label}, ${r.up} rose, ${r.down} fell and ${r.same} stayed the same of ${r.total}`).join('; ')}.`}>
      <line x1={sameX - 12} x2={sameX - 12} y1={T - 14} y2={T + rows.length * rowH - 20} className="sf-vis-axis" />
      <line x1={cx} x2={cx} y1={T - 14} y2={T + rows.length * rowH - 20} className="sf-vis-axis" />
      {rows.map((r, i) => {
        const y = T + i * rowH;
        return (
          <g key={r.key} className="sf-vis-row" style={{ ['--i' as string]: i }} data-on={on ? '1' : '0'}>
            <text x={cx - 54 - Math.max(...rows.map((q) => q.down)) * sc} y={y + barH / 2 + 5} textAnchor="end" className="sf-vis-label">
              {r.label}
            </text>
            <rect x={cx - r.down * sc} y={y} width={r.down * sc} height={barH} rx="3" className="sf-vis-bar is-down sf-vis-seg" opacity={act && act !== 'down' ? 0.3 : 1} onClick={() => toggle('down')} onMouseEnter={() => setHovKind('down')} onMouseLeave={() => setHovKind(null)} />
            <rect x={cx} y={y} width={r.up * sc} height={barH} rx="3" className="sf-vis-bar sf-vis-seg" opacity={act && act !== 'up' ? 0.3 : 1} onClick={() => toggle('up')} onMouseEnter={() => setHovKind('up')} onMouseLeave={() => setHovKind(null)} />
            <g opacity={act && act !== 'down' ? 0.3 : 1} className="sf-vis-seg">
              <text key={`d-${act}`} x={cx - r.down * sc - 8} y={y + barH / 2 + 6} textAnchor="end" className="sf-vis-value sf-vis-swap">
                {shown(r, 'down')}
              </text>
            </g>
            <g opacity={act && act !== 'up' ? 0.3 : 1} className="sf-vis-seg">
              <text key={`u-${act}`} x={cx + r.up * sc + 8} y={y + barH / 2 + 6} className="sf-vis-value sf-vis-swap">
                {shown(r, 'up')}
              </text>
            </g>
            <rect x={sameX} y={y} width={r.same * sc} height={barH} rx="3" className="sf-vis-bar is-flat sf-vis-seg" opacity={act && act !== 'same' ? 0.3 : 1} onClick={() => toggle('same')} onMouseEnter={() => setHovKind('same')} onMouseLeave={() => setHovKind(null)} />
            <g opacity={act && act !== 'same' ? 0.3 : 1} className="sf-vis-seg">
              <text key={`s-${act}`} x={sameX + r.same * sc + 8} y={y + barH / 2 + 6} className="sf-vis-value sf-vis-swap">
                {shown(r, 'same')}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
    </div>
  );
}

// One neighborhood's two snapshots, from the same file as the "since 2022" figures: how many restaurants, and the share in each tier
function snapOf(data: Data, id: string) {
  const r = data.raw.changeRows.find((x) => x.nbhd_id === id);
  if (!r) return null;
  const mk = (y: string) => {
    const n = Number(r[`restaurants_${y}`]);
    const chain = Number(r[`chain_share_${y}`]);
    const mini = Number(r[`mini_share_${y}`]);
    const mid = Number(r[`mid_share_${y}`]);
    const big = Number(r[`big_share_${y}`]);
    const shares: Record<Tier, number> = { independent: 1 - chain, mini_chain: mini, chain: mid, big_chain: big };
    const counts = Object.fromEntries((Object.keys(shares) as Tier[]).map((k) => [k, Math.round(shares[k] * n)])) as Record<Tier, number>;
    return { n, chain, shares, counts };
  };
  return { y22: mk('2022'), y26: mk('2026') };
}

// Two neighborhoods that began at nearly the same chain share, as stacked bars of what their restaurants were in 2022 and in 2026
const CLOSE = [
  { name: 'Williamsburg', boro: 'brooklyn' },
  { name: 'SoHo', boro: 'manhattan' },
];
// The key above a graph: a segmented control that also picks which kind to focus. With no onPick it is just a key.
interface KeyItem {
  k: string | null;
  text: string;
  swatch?: string;
  ring?: 'open' | 'filled';
}
// The legend for the three sizes of chain, the same in every graph that shows them. `size` keys are mini, mid and big; `tier` keys are the data's own.
const SIZES = [
  { size: 'mini', tier: 'mini_chain', text: 'Mini chains (3 to 9)', swatch: TIERS[1].token },
  { size: 'mid', tier: 'chain', text: 'Mid-size chains (10 to 49)', swatch: TIERS[2].token },
  { size: 'big', tier: 'big_chain', text: 'Big chains (50 or more)', swatch: TIERS[3].token },
] as const;
const sizeKey = (by: 'size' | 'tier'): KeyItem[] => [{ k: null, text: 'All chains' }, ...SIZES.map((z) => ({ k: z[by], text: z.text, swatch: z.swatch }))];
function ChartKey({ items, value, label, onPick, onHover }: { items: KeyItem[]; value?: string | null; label: string; onPick?: (k: string | null) => void; onHover?: (k: string | null) => void }) {
  return (
    <div className="sf-close-key">
      <div className={`sf-keyseg${onPick ? '' : ' is-static'}`} role="group" aria-label={label}>
        {items.map((it) => {
          const mark = it.ring ? <i className={it.ring === 'open' ? 'is-ring' : 'is-dot'} /> : it.swatch ? <i style={{ background: it.swatch }} /> : null;
          if (!onPick) {
            return (
              <span key={it.text}>
                {mark}
                {it.text}
              </span>
            );
          }
          const on = it.k === null ? !value : value === it.k;
          return (
            <button type="button" key={it.text} aria-pressed={on} className={on ? 'is-on' : ''} onClick={() => onPick(it.k)} onMouseEnter={() => onHover?.(it.k)} onMouseLeave={() => onHover?.(null)}>
              {mark}
              {it.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// A search field that shows the chosen neighborhood as a headline and opens a ranked list of matches, each with its 2026 chain share and change since 2022
function NbhdPicker({ options, value, taken, label, align, change, onChange }: { options: Nbhd[]; value: string; taken: string[]; label: string; align: 'left' | 'right'; change: (id: string) => number | null; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);
  const cur = options.find((o) => o.id === value);
  const needle = q.trim().toLowerCase();
  const list = needle
    ? options
        .filter((o) => o.name.toLowerCase().includes(needle))
        .sort((a, b) => a.name.toLowerCase().indexOf(needle) - b.name.toLowerCase().indexOf(needle) || a.name.localeCompare(b.name))
        .slice(0, 8)
    : SUGGESTED.map((nm) => options.find((o) => o.name === nm)).filter((o): o is Nbhd => !!o);
  const blocked = (o: Nbhd) => taken.includes(o.id) && o.id !== value;
  const pick = (o: Nbhd) => {
    if (blocked(o)) return;
    onChange(o.id);
    setOpen(false);
    setQ('');
    inp.current?.blur();
  };
  const mark = (name: string) => {
    const i = needle ? name.toLowerCase().indexOf(needle) : -1;
    if (i < 0) return name;
    return (
      <>
        {name.slice(0, i)}
        <mark>{name.slice(i, i + needle.length)}</mark>
        {name.slice(i + needle.length)}
      </>
    );
  };
  return (
    <div className="sf-pick" ref={box}>
      <label className={`sf-pick-field${open ? ' is-open' : ''}`}>
        <input
          ref={inp}
          role="combobox"
          aria-expanded={open}
          aria-controls={`pick-${label}`}
          aria-label={`${label}: ${cur?.name ?? ''}. Type to search.`}
          autoComplete="off"
          spellCheck={false}
          placeholder={cur?.name ?? ''}
          value={q}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setQ('');
              inp.current?.blur();
            } else if (e.key === 'Enter') {
              const first = list.find((o) => !blocked(o));
              if (first) pick(first);
            }
          }}
        />
        <small>{cur ? boroLabel(cur.boro) : ''}</small>
      </label>
      {open && (
        <div className={`sf-pick-pop is-${align}`} id={`pick-${label}`} role="listbox" aria-label={label}>
          {!needle && <div className="sf-pick-group">Try one of these, or type to search {options.length} neighborhoods</div>}
          {list.length === 0 && <div className="sf-pick-empty">No neighborhood matches “{q.trim()}”</div>}
          {list.map((o) => {
            const d = change(o.id);
            return (
              <div key={o.id} role="option" aria-selected={o.id === value} aria-disabled={blocked(o)} tabIndex={-1} className={`sf-pick-item${o.id === value ? ' is-cur' : ''}${blocked(o) ? ' is-taken' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)}>
                <span className="sf-pick-nm">
                  <b>{mark(o.name)}</b>
                  <small>
                    {boroLabel(o.boro)}
                    {blocked(o) ? ' · already shown' : ''}
                  </small>
                </span>
                <span className="sf-pick-sh">{pts(o.chainShare)}</span>
                {d !== null && <span className={`sf-pick-chg ${d >= 0 ? 'is-up' : 'is-down'}`}>{d >= 0 ? '+' : '\u2212'}{Math.abs(d * 100).toFixed(1)}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const SUGGESTED = ['Park Slope', 'Astoria', 'Midtown West', 'Financial District', 'Harlem', 'Flushing'];

function CloseUps({ data, on }: { data: Data; on: boolean }) {
  const defaults = useMemo(() => CLOSE.map((c) => data.nbhds.find((x) => x.name === c.name && x.boro === c.boro)?.id ?? ''), [data]);
  const [sel, setSel] = useState<string[]>(defaults);
  // Neighborhoods that can be picked: the ones with figures for both years
  const options = useMemo(() => {
    const have = new Set(data.raw.changeRows.map((r) => r.nbhd_id));
    return data.nbhds.filter((n) => n.eligible && have.has(n.id)).sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);
  // Hovering or clicking a tier (a segment or a legend item) lightens the others in both neighborhoods and swaps the figures to that tier
  const [hovTier, setHovTier] = useState<Tier | null>(null);
  const [pin, setPin] = useState<Tier | null>(null);
  const act = hovTier ?? pin;
  const toggle = (k: Tier) => setPin(pin === k ? null : k);
  const reset = () => {
    setSel(defaults);
    setPin(null);
  };
  const changeOf = (id: string) => {
    const sn = snapOf(data, id);
    return sn ? sn.y26.chain - sn.y22.chain : null;
  };
  const blocks = sel.map((id) => {
    const n = data.nbhds.find((x) => x.id === id);
    const snap = n ? snapOf(data, n.id) : null;
    return n && snap ? { n, snap } : null;
  });
  // One scale for both neighborhoods, so a column in one is as tall as the same share in the other. It grows if a pick is above 25%.
  const maxShare = Math.max(0, ...blocks.flatMap((b) => (b ? [b.snap.y22.chain, b.snap.y26.chain] : [])));
  const top = Math.max(0.25, Math.ceil(maxShare * 10) / 10);
  const stack = [TIERS[3], TIERS[2], TIERS[1]]; // big at the bottom, as in the year-by-year chart
  const r1 = (v: number) => Math.round(v * 1000);
  const W = 250;
  const H = 196;
  const base = 220;
  const y = (v: number) => base - (v / top) * H;
  const grid: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += 0.1) grid.push(Math.round(v * 10) / 10);
  const x1 = 118; // right edge of the 2022 column
  const x2 = 166; // left edge of the 2026 column
  const tierName = (k: Tier) => TIERS.find((t) => t.key === k)?.label ?? '';
  const dirty = pin !== null || sel.some((v, i) => v !== defaults[i]);
  return (
    <div className="sf-close" role="group" aria-label="Share of restaurants that are chains in two neighborhoods, 2022 and 2026, on one scale.">
      <div className="sf-close-key">
        <ChartKey
          label="Size of chain"
          value={pin}
          items={sizeKey('tier')}
          onPick={(k) => setPin(k === null || pin === k ? null : (k as Tier))}
          onHover={(k) => setHovTier(k as Tier | null)}
        />
        {dirty && (
          <button type="button" className="sf-close-reset" onClick={reset} aria-label="Reset to default" title="Reset to default">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </div>
      <div className="sf-close-pair">
        {blocks.map((b, bi) => {
          const total = b ? (r1(b.snap.y26.chain) - r1(b.snap.y22.chain)) / 10 : 0;
          const change = b && act ? (r1(b.snap.y26.shares[act]) - r1(b.snap.y22.shares[act])) / 10 : total;
          const what = act ? `${tierName(act).toLowerCase()} share` : 'chain share';
          return (
            <div key={bi} className="sf-close-col">
              <NbhdPicker options={options} value={sel[bi]} taken={sel} label={`Neighborhood ${bi + 1}`} align={bi === 0 ? 'left' : 'right'} change={changeOf} onChange={(id) => setSel(sel.map((v, i) => (i === bi ? id : v)))} />
              {b && (
                <>
                  <p key={act ?? 'all'} className={`sf-close-kpi sf-vis-swap-html${change < 0 ? ' is-down' : change === 0 ? ' is-flat' : ''}`}>
                    <b>
                      {change > 0 ? '+' : change < 0 ? '\u2212' : ''}
                      {Math.abs(change).toFixed(1)}
                    </b>
                    <span>points in {what}, 2022 to 2026</span>
                  </p>
                  <svg className="sf-close-svg" preserveAspectRatio="xMidYMin meet" viewBox={`0 0 ${W} 256`} role="img" aria-label={`${b.n.name}: ${pts(b.snap.y22.chain)} in 2022 and ${pts(b.snap.y26.chain)} in 2026`}>
                    {grid.map((v) => (
                      <g key={v}>
                        <line x1={34} x2={W} y1={y(v)} y2={y(v)} className={v === 0 ? 'sf-vis-axis' : 'sf-vis-grid'} />
                        {v > 0 && (
                          <text x={28} y={y(v) + 4} textAnchor="end" className="sf-vis-tick">
                            {Math.round(v * 100)}%
                          </text>
                        )}
                      </g>
                    ))}
                    {(() => {
                      let a = 0;
                      let c = 0;
                      return stack.map((t) => {
                        const v1 = b.snap.y22.shares[t.key];
                        const v2 = b.snap.y26.shares[t.key];
                        const d = `M${x1} ${y(a + v1)} C${(x1 + x2) / 2} ${y(a + v1)},${(x1 + x2) / 2} ${y(c + v2)},${x2} ${y(c + v2)} L${x2} ${y(c)} C${(x1 + x2) / 2} ${y(c)},${(x1 + x2) / 2} ${y(a)},${x1} ${y(a)}Z`;
                        a += v1;
                        c += v2;
                        return <path key={t.key} d={d} fill={t.token} className="sf-vis-ribbon" opacity={act && act !== t.key ? 0.12 : 0.34} />;
                      });
                    })()}
                    {[
                      { label: '2022', v: b.snap.y22, x: 66 },
                      { label: '2026', v: b.snap.y26, x: 166 },
                    ].map((col, ci) => {
                      let acc = 0;
                      const shown = act ? col.v.shares[act] : col.v.chain;
                      return (
                        <g key={col.label} className="sf-vis-col" style={{ ['--i' as string]: bi * 2 + ci }} data-on={on ? '1' : '0'}>
                          {stack.map((t) => {
                            const v = col.v.shares[t.key];
                            const y0 = y(acc);
                            acc += v;
                            const h = Math.max(0, y0 - y(acc));
                            return (
                              <g key={t.key} className="sf-vis-seg" opacity={act && act !== t.key ? 0.28 : 1} onClick={() => toggle(t.key)} onMouseEnter={() => setHovTier(t.key)} onMouseLeave={() => setHovTier(null)}>
                                <rect x={col.x} y={y(acc)} width={52} height={h} fill={t.token} />
                              </g>
                            );
                          })}
                          <text key={act ?? 'all'} x={col.x + 26} y={y(col.v.chain) - 7} textAnchor="middle" className="sf-vis-value sf-vis-swap">
                            {pts(shown)}
                          </text>
                          <text x={col.x + 26} y={base + 17} textAnchor="middle" className="sf-vis-tick is-strong">
                            {col.label}
                          </text>
                          <text x={col.x + 26} y={base + 32} textAnchor="middle" className="sf-vis-sub">
                            {num(col.v.n)} restaurants
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// The closing picture: the three figures as a restaurant check, with the answer as the total
function ConclusionCheck({ data, was, brands }: { data: Data; was: number | null; brands: BrandRow[] | null }) {
  const { href } = useUrl();
  const kpi = (id: string) => data.kpi.get(`nyc:${id}`);
  const pen = kpi('chain_penetration');
  const top = kpi('top_brand_share');
  const bc = kpi('chain_brands');
  const brand = (key: string) => brands?.find((r) => r.key === key);
  const rows: { label: string; a: string; b: string }[] = [];
  // The same order as the page: the city, the chains, then how alike neighborhoods are
  if (pen) rows.push({ label: 'Chain share', a: pts(pen.v2022), b: pts(pen.v2026) });
  if (bc) rows.push({ label: 'Chain brands', a: num(bc.v2022), b: num(bc.v2026) });
  if (top) rows.push({ label: `${data.brands[0]?.name ?? 'Largest chain'}’s share`, a: pts(top.v2022), b: pts(top.v2026) });
  for (const key of ['BLANK STREET', '7TH STREET BURGER']) {
    const r = brand(key);
    if (r) rows.push({ label: `${r.label} locations`, a: num(r.was), b: num(r.now) });
  }
  if (was !== null) rows.push({ label: 'Median similarity', a: String(score(was)), b: String(score(data.city.medianSim)) });
  return (
    <div className="sf-check-wrap" role="group" aria-label={`The three figures, 2022 and 2026: ${rows.map((r) => `${r.label}, ${r.a} then ${r.b}`).join('; ')}. Verdict: not clearly.`}>
      <div className="sf-check">
      <p className="sf-check-name">
        <img src={`${import.meta.env.BASE_URL}sameification-on-light.svg`} alt="" width="44" height="44" />
        <b>
          Same-ification <span>NYC</span>
        </b>
      </p>
      <p className="sf-check-sub">2022 vs. 2026</p>
      <table aria-hidden="true">
        <thead>
          <tr>
            <th />
            <th>2022</th>
            <th>2026</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>{r.label}</td>
              <td>{r.a}</td>
              <td>
                <b>{r.b}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sf-check-total" aria-hidden="true">
        <span>VERDICT</span>
        <span>NOT CLEARLY</span>
      </p>
      <div className="sf-check-sign" aria-hidden="true">
        <svg viewBox={SIG_VIEWBOX}>
          {SIG_STEPS.map((p) => (
            <path key={p.t} className="sf-sig-step" style={{ ['--d' as string]: `${p.t}ms` } as React.CSSProperties} d={p.d} />
          ))}
        </svg>
        <span className="sf-check-x">✕</span>
        <span className="sf-check-line" />
      </div>
      <p className="sf-check-thanks" aria-hidden="true">
        CUSTOMER COPY
      </p>
      <StateLink to={href({ v: 'map' })} className="sf-check-bars" aria-label="Explore the map">
        {Array.from({ length: 52 }, (_, n) => (
          <i key={n} aria-hidden="true" style={{ width: [1, 2, 1, 3, 1, 1, 2][n % 7], marginRight: [1, 2, 1][n % 3] }} />
        ))}
      </StateLink>
    </div>
    </div>
  );
}

// The closest pair, a pair from the middle, and the pair furthest apart. A pair's score is one neighborhood against one other.
// Only neighborhoods with 10 or more chains are used, the same rule as the "closest pair" on the home page, because two neighborhoods with a handful of chains each can match or miss by accident.
export function similarPairs(data: Data) {
  const ok = data.ranked.filter((n) => n.simOk && n.chainBrands >= 10);
  const E = data.ranked.length;
  const all: { a: (typeof ok)[number]; b: (typeof ok)[number]; s: number }[] = [];
  for (let i = 0; i < ok.length; i++) for (let j = i + 1; j < ok.length; j++) all.push({ a: ok[i], b: ok[j], s: data.sim[ok[i].idx * E + ok[j].idx] });
  all.sort((p, q) => q.s - p.s);
  if (!all.length) return [];
  return [
    { ...all[0], note: 'The closest pair in the city' },
    { ...all[Math.floor(all.length / 2)], note: 'A pair from the middle' },
    { ...all[all.length - 1], note: 'The pair furthest apart' },
  ];
}

function SimilarityPairs({ data, on }: { data: Data; on: boolean }) {
  const picks = useMemo(() => similarPairs(data), [data]);
  const COLS = 24;
  const CH = 510;
  // Each neighborhood is a strip with one column per chain, and a tie joins a chain that both have. Darker means more locations.
  const strips = useMemo(
    () =>
      picks.map((p) => {
        const cols = data.brands
          .filter((br) => br.tier !== 'independent')
          .map((br) => ({ name: br.name, a: br.nbhds.get(p.a.id) ?? 0, b: br.nbhds.get(p.b.id) ?? 0 }))
          .filter((c) => c.a + c.b > 0);
        const shared = cols.filter((c) => c.a > 0 && c.b > 0).length;
        const top = cols.sort((x, y) => y.a + y.b - (x.a + x.b)).slice(0, COLS);
        return { top, shared, max: Math.max(1, ...top.flatMap((c) => [c.a, c.b])) };
      }),
    [data, picks],
  );
  const [hov, setHov] = useState<{ i: number; k: number } | null>(null);
  const rowH = 152;
  const T = 34;
  const cw = VW / COLS;
  const shade = (v: number, max: number) => 0.25 + 0.75 * Math.sqrt(v / max);
  return (
    <svg className="sf-vis-svg" viewBox={`0 0 ${VW} ${CH}`} role="img" aria-label={`Three pairs of neighborhoods and their similarity scores. ${picks.map((p, i) => `${p.a.name} and ${p.b.name}, ${score(p.s)} out of 100, ${strips[i].shared} chains in both`).join('; ')}.`}>
      {picks.map((p, i) => {
        const y = T + i * rowH;
        const st = strips[i];
        const h = hov && hov.i === i ? st.top[hov.k] : null;
        return (
          <g key={p.a.id + p.b.id} className="sf-vis-row" style={{ ['--i' as string]: i }} data-on={on ? '1' : '0'}>
            <text x={0} y={y + 34} className="sf-vis-bignum">
              {score(p.s)}
            </text>
            <text x={64} y={y + 18} className="sf-vis-label sf-fp-names">
              <tspan className="sf-fp-ink-a">{p.a.name}</tspan>
              <tspan> and </tspan>
              <tspan className="sf-fp-ink-b">{p.b.name}</tspan>
            </text>
            <text x={64} y={y + 38} className="sf-vis-sub">
              {p.note}
            </text>
            {st.top.map((c, k) => {
              const x = k * cw;
              const dim = h && hov && hov.k !== k;
              return (
                <g key={c.name} opacity={dim ? 0.35 : 1} className="sf-vis-seg" onMouseEnter={() => setHov({ i, k })} onMouseLeave={() => setHov(null)}>
                  {c.a > 0 && c.b > 0 && <line x1={x + cw / 2} x2={x + cw / 2} y1={y + 84} y2={y + 96} className="sf-fp-tie" />}
                  <rect x={x + 1} y={y + 58} width={cw - 2} height={26} rx="2" className={c.a ? 'sf-fp-a' : 'sf-fp-none'} fillOpacity={c.a ? shade(c.a, st.max) : undefined} />
                  <rect x={x + 1} y={y + 96} width={cw - 2} height={26} rx="2" className={c.b ? 'sf-fp-b' : 'sf-fp-none'} fillOpacity={c.b ? shade(c.b, st.max) : undefined} />
                  {/* A taller invisible target, so the thin columns are easy to hover */}
                  <rect x={x} y={y + 52} width={cw} height={76} fill="transparent" />
                </g>
              );
            })}
            <text key={h ? h.name : 'all'} x={0} y={y + 142} className="sf-vis-sub sf-vis-swap">
              {h ? `${h.name}: ${h.a} in ${p.a.name}, ${h.b} in ${p.b.name}` : st.shared === 0 ? 'No chain is in both neighborhoods.' : `${st.shared} ${st.shared === 1 ? 'chain is' : 'chains are'} in both neighborhoods.`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function SourceTimeline({ on }: { on: boolean }) {
  const L = 40;
  const R = 40;
  const y = 190;
  const slot = (VW - L - R) / (YEARS.length - 1);
  return (
    <svg className="sf-vis-svg" viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label="Timeline from 2019 to 2026. 2022 and 2026 are measured from inspection files. The years between are estimated.">
      <line x1={L} x2={VW - R} y1={y} y2={y} className="sf-vis-axis" />
      {YEARS.map((year, i) => {
        const real = SNAPSHOT_YEARS.has(year);
        const x = L + i * slot;
        return (
          <g key={year} className="sf-vis-row" style={{ ['--i' as string]: i }} data-on={on ? '1' : '0'}>
            <circle cx={x} cy={y} r={real ? 11 : 7} className={real ? 'sf-vis-dot is-real' : 'sf-vis-dot'} />
            <text x={x} y={y + 38} textAnchor="middle" className={`sf-vis-tick${real ? ' is-strong' : ''}`}>
              {year}
            </text>
          </g>
        );
      })}
      <g transform={`translate(${L}, 290)`}>
        <circle cx="8" cy="0" r="8" className="sf-vis-dot is-real" />
        <text x="26" y="4" className="sf-vis-label is-left">
          Measured: a full inspection file (March 2022 and 2026)
        </text>
        <circle cx="8" cy="34" r="6" className="sf-vis-dot" />
        <text x="26" y="38" className="sf-vis-label is-left">
          Estimated: restaurants counted as open from their inspection dates
        </text>
      </g>
    </svg>
  );
}

/* ---------- The steps ---------- */

interface Step {
  id: string;
  title: string;
  body: ReactNode;
}

// Tells its child whether it is on screen, so an inline picture can wait until it is seen before it plays
function OnView({ children }: { children: (on: boolean, ref: React.Ref<HTMLDivElement>) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold: 0.5, rootMargin: '0px 0px -8% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <>{children(on, ref)}</>;
}

export function Story({ data, href, entering = false }: { data: Data | null; href: (p: Patch) => string; entering?: boolean }) {
  const { timeline } = useTimeline();
  const brands = useBrandChange();
  const y22 = useYearData(data as Data, data ? 2022 : null);
  const was = data && y22.status === 'ready' && y22.data !== data ? y22.data.city.medianSim : null;
  const compact = useMedia(COMPACT_QUERY);
  const [active, setActive] = useState(0);
  const pageRef = useRef<HTMLElement>(null);
  const stepRefs = useRef<(HTMLElement | null)[]>([]);
  const [stageH, setStageH] = useState(0);

  const steps = useMemo<Step[]>(() => {
    if (!data) return [];
    const kpi = (id: string) => data.kpi.get(`nyc:${id}`);
    const pen = kpi('chain_penetration');
    const mini = kpi('mini_share');
    const mid = kpi('mid_share');
    const big = kpi('big_share');
    const bc = kpi('chain_brands');
    const topShare = kpi('top_brand_share');
    const top10 = kpi('top10_share');
    const ch = changeSummary(data);
    const closest = similarPairs(data)[0];
    const biggest = data.brands[0]?.name;
    const biggestTotal = data.brands[0]?.total;
    const pick = (key: string) => brands?.find((r) => r.key === key);
    const blank = pick('BLANK STREET');
    const seventh = pick('7TH STREET BURGER');
    // Boroughs by how much their chain share rose
    const bor = BOROS.map((key) => ({ key, label: boroLabel(key), k: data.kpi.get(`${key}:chain_penetration`) }))
      .filter((r): r is { key: string; label: string; k: NonNullable<typeof r.k> } => !!r.k)
      .map((r) => ({ ...r, was: r.k.v2022, now: r.k.v2026, gain: (r.k.v2026 - r.k.v2022) * 100 }));
    const byGain = [...bor].sort((a, b) => b.gain - a.gain);
    const byShare = [...bor].sort((a, b) => b.now - a.now);
    const allRose = bor.length > 0 && bor.every((r) => r.gain > 0);
    const split = boroughSplit(data).filter((r) => r.up + r.down > 0);
    const bySplit = [...split].sort((a, b) => b.up / (b.up + b.down) - a.up / (a.up + a.down));
    const both = split.length > 0 && split.every((r) => r.up > 0 && r.down > 0);
    // The chains that added the most locations, and how many of them are mid-size
    const topAdds = brands ? [...brands].sort((a, b) => b.now - b.was - (a.now - a.was)).slice(0, 8) : [];
    const midAdds = topAdds.filter((r) => r.tier === 'mid').length;
    const bestMid = topAdds.find((r) => r.tier !== 'big');
    const bestBig = topAdds.find((r) => r.tier === 'big');
    const word = (n: number) => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][n] ?? String(n);
    // Williamsburg and SoHo, from the 2022 and 2026 files
    const close = CLOSE.map((c) => {
      const n = data.nbhds.find((x) => x.name === c.name && x.boro === c.boro);
      const snap = n ? snapOf(data, n.id) : null;
      return n && snap ? { n, ...snap } : null;
    });
    const [wb, so] = close;
    const smallChains = (c: Record<Tier, number>) => c.mini_chain + c.chain;
    // Names read differently at the start of a sentence, after "the", and after "in" or "on"
    const lead = (l: string) => (l === 'Bronx' ? 'The Bronx' : l);
    const mid2 = (l: string) => (l === 'Bronx' ? 'the Bronx' : l);
    const at = (l: string) => (l === 'Bronx' ? 'In the Bronx' : l === 'Staten Island' ? 'On Staten Island' : `In ${l}`);
    return [
      {
        id: 'question',
        title: 'Have the same restaurants been popping up around NYC?',
        body: (
          <>
            <p>As a NYC native who grew up in Queens, I can't help but notice how different the restaurant landscape has become over the years. Much of my childhood was spent in Flushing. In fact, one of my first memories is 4-year-old me asking my mom for my very own adult-sized bowl of noodle soup at this mom & pop shop in the Golden Mall food court, back before its modernization renovations. When I started high school in Manhattan, I gained new-found freedom through my commute from Flushing on the 7 train and loved to explore different neighborhoods and find some good eats. </p>
            <p>
              So, when I left home for college in Massachusetts and returned home every now and then, I was surprised by how fast restaurants had changed and how many of my favorite spots had closed down. Although, I've memorized much of the geography of NYC by heart, as I walk down those same streets, it's hard to recognize many of the stores that have since turned into well-known chains. Alongside my personal experiences, the word "same-ification" has recently kept popping up on my social media feed, inspiring this project and finding a concrete answer.
            </p>
          </>
        ),
      },
      {
        id: 'limits',
        title: 'Overview of the data',
        body: (
          <>
          <p>
               A quick overview (read more in the <StateLink to={href({ v: 'method' })} className="sf-inline">methodology section</StateLink>!): to break down the trends, this project maps every restaurant in the city's health inspection records to one of {num(data.nbhds.length)} neighborhoods. A restaurant with three or more locations in the five boroughs counts as a chain. The map shades each neighborhood by the share of its restaurants that are chains. Chains are further grouped by tier: mini chains have 3 to 9 locations, mid-size chains have 10 to 49, and big chains have 50 or more, allowing us to differentiate between well-established chains, think Dunkin or McDonald's, against smaller chains, such as Sweetgreen or Blank Street.
            </p>
            <p>
              Chain share refers to the amount of restaurants in a neighborhood that are chains. For example, if a neighborhood has 100 restaurants and 20 of them are chains, then the chain share is 20%. The same applies to boroughs and the city as a whole.
            </p>
            <p>The data comes from the city's restaurant inspection records. There are two snapshots, one from March 2022 and one from 2026. The years between are estimated from inspection dates. A restaurant that closed between the two files drops, and the year it closed is not known. Additionally, a chain is a count of locations city-wide, not internationally. </p>
          </>
        ),
      },
      {
        id: 'share',
        title: 'The chain share is increasing',
        body: (
          <>
            <p>
              According to official 2026 city inspection data, New York City boasts over {num(data.city.restaurants)} restaurants. {pen ? pts(pen.v2026) : 'a share'} of these restaurants are chains. In March 2022, it was {pen ? pts(pen.v2022) : 'lower'}
              {pen ? `, so the share went up ${(pen.change * 100).toFixed(1)} points` : ''}.
            </p>
            {mini && mid && big && (
              <p>
                Smaller chains account for the increase. Mini chains (restaurants with 3 to 9 locations) went from {pts(mini.v2022)} to {pts(mini.v2026)} of all restaurants, and mid-size chains (10 to 49 locations) went from {pts(mid.v2022)} to {pts(mid.v2026)}. Big chains (50 or more locations) actually decreased from {pts(big.v2022)} to {pts(big.v2026)}.
              </p>
            )}
          </>
        ),
      },
      {
        id: 'boroughs',
        title: allRose ? 'Every borough’s chain share went up' : 'The boroughs moved by different amounts',
        body: (
          <>
            <p>
              {allRose ? 'Chain share rose in all five boroughs between 2022 and 2026.' : 'Chain share changed in different ways across the boroughs between 2022 and 2026.'}
              {byGain.length > 2 ? ` ${lead(byGain[0].label)} and ${mid2(byGain[1].label)} gained the most, by ${byGain[0].gain.toFixed(1)} and ${byGain[1].gain.toFixed(1)} points, respectively. ${lead(byGain[byGain.length - 1].label)} gained the least, ${byGain[byGain.length - 1].gain.toFixed(1)} points.` : ''}
              {byShare.length > 1 ? ` ${lead(byShare[0].label)} is the most chain-heavy borough at ${pts(byShare[0].now)}, and ${mid2(byShare[byShare.length - 1].label)} the least chain-heavy at ${pts(byShare[byShare.length - 1].now)}.${pen ? ` For comparison, the citywide share is ${pts(pen.v2026)}.` : ''}` : ''}
            </p>
          </>
        ),
      },
      {
        id: 'inside',
        title: 'Neighborhoods inside a borough do not move together',
        body: (
          <>
            <p>
              Despite the total chain share increasing {allRose ? 'across all boroughs' : 'citywide'} between 2022 and 2026, chain share rose in {ch.up} of {ch.total} neighborhoods and fell in {ch.down}. The rest did not change.
            </p>
            {bySplit.length > 1 && (
              <p>
                {both ? 'Every borough has some of each. ' : ''}
                {at(bySplit[0].label)}, {bySplit[0].up} rose and {bySplit[0].down} fell. {at(bySplit[bySplit.length - 1].label)}, {bySplit[bySplit.length - 1].up} rose and {bySplit[bySplit.length - 1].down} fell.
              </p>
            )}
          </>
        ),
      },
      {
        id: 'brands',
        title: 'Growth is spread across chains',
        body: (
          <>
            <p>
              {biggest && topShare && biggestTotal ? `${biggest} is the largest chain in NYC with ${num(biggestTotal)} locations, but its share of chain locations fell from ${pts(topShare.v2022)} to ${pts(topShare.v2026)}. ` : ''}
              {top10 ? `The ten biggest chains went from ${pts(top10.v2022)} to ${pts(top10.v2026)}. ` : ''}
              {bc ? `Over the years, the number of chain brands rose from ${num(bc.v2022)} to ${num(bc.v2026)}.` : ''}
            </p>
            {blank && seventh && (
              <p>
                This graph shows the chains with the most locations added. Drawing attention to smaller chains that have recently gained prominence, such as {blank.label}, which grew from {blank.was} to {blank.now} locations and also {seventh.label}, from {seventh.was} to {seventh.now}.
              </p>
            )}
            {midAdds > 0 && bestMid && bestBig && (
              <p>
                {word(midAdds)} of the {word(topAdds.length).toLowerCase()} chains that added the most locations are mid-size chains. Their gains are as much as the biggest chain's: {bestMid.label} added {bestMid.now - bestMid.was} locations and {bestBig.label} added {bestBig.now - bestBig.was}.
              </p>
            )}
          </>
        ),
      },
      {
        id: 'closeup',
        title: 'Let\'s zoom into influential neighborhoods',
        body: (
          <>
            {wb && so && (
              <>
                <p>
                  In 2022, {pts(wb.y22.chain)} of Williamsburg's restaurants were chains, and {pts(so.y22.chain)} of SoHo's. By 2026, Williamsburg was at {pts(wb.y26.chain)} and SoHo at {pts(so.y26.chain)}. Williamsburg added {wb.y26.n - wb.y22.n} restaurants and SoHo added {so.y26.n - so.y22.n}.
                </p>
                <p>
                  In Williamsburg, mini and mid-size chain restaurants went from {smallChains(wb.y22.counts)} to {smallChains(wb.y26.counts)}, while big chains went from {wb.y22.counts.big_chain} to {wb.y26.counts.big_chain}. SoHo's mini and mid-size chains went from {smallChains(so.y22.counts)} to {smallChains(so.y26.counts)}, and its independents from {so.y22.counts.independent} to {so.y26.counts.independent}.
                </p>
                <p>
                  Use the tool to explore other neighborhoods!
                </p>
              </>
            )}
          </>
        ),
      },
      {
        id: 'alike',
        title: 'Similarity between neighborhoods',
        body: (
          <>
            <p>The similarity score covers what chains a neighborhood has. It compares the chains in two neighborhoods on a scale from 0 to 100 and is either based on overlap or mix (accounting for the amount of locations in a neighborhood). A score of 100 means they have the same chains in the same proportions, and 0 means they share none. Learn more in the <StateLink to={`${href({ v: 'method' })}#similarity`} className="sf-inline">methodology section</StateLink>.</p>
            <p>
              {closest ? ` The closest pair in the city, ${closest.a.name} and ${closest.b.name}, scores ${score(closest.s)}.` : ''} Another way of comparison is looking at individual neighborhoods. In this view, a neighborhood's own score is its average against every other neighborhood. The median is {score(data.city.medianSim)} in 2026
              {was === null ? '.' : data.city.medianSim < was ? `, down from ${score(was)} in 2022. Neighborhoods are a little less alike than before, even though chain share went up.` : `, up from ${score(was)} in 2022.`} No neighborhood averages above {Math.round(Math.max(0, ...data.ranked.map((n) => (n.simScore ?? 0) * 100)))}.
            </p>
          </>
        ),
      },
      {
        id: 'conclusion',
        title: 'So, are neighborhoods truly losing their unique identities?',
        body: (
          <>
            <p>
               Although more of the city's restaurants are chains, the growth is spread across many smaller brands and is uneven from one neighborhood to the next, rather than one chain taking over. Do note the rise of chains such as Blank Street and 7th Street Burger, which are not the biggest chains but are growing quickly.
              {was !== null ? ` Despite this, neighborhoods remain distinct from each other: the median similarity score is ${score(data.city.medianSim)}, ${data.city.medianSim < was ? `down from ${score(was)} in 2022` : `compared with ${score(was)} in 2022`}.` : ''} Although chains are growing, currently, restaurants alone will not settle whether a neighborhood has lost its individuality. Perhaps, not enough time has passed yet for the story to fully unfold.
            </p>
            <p className="sf-story-actions">
              <StateLink to={href({ v: 'map' })} className="sf-btn is-primary is-large">
                Explore the Map
              </StateLink>
              <StateLink to={href({ v: 'method' })} className="sf-btn is-large">
                Methodology
              </StateLink>
            </p>
          </>
        ),
      },
    ];
  }, [data, brands, was, href]);

  // The step crossing the middle of the page is the current one
  useEffect(() => {
    const root = pageRef.current;
    if (!root || !steps.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step));
      },
      { root, rootMargin: '-45% 0px -45% 0px', threshold: 0 },
    );
    stepRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [steps.length]);

  // The picture is as tall as the page's visible area, so it can stay in place while the text moves
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const ro = new ResizeObserver(([e]) => setStageH(Math.round(e.contentRect.height)));
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  const go = (i: number) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    stepRefs.current[i]?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  };

  // One step's picture. On the stage (wide layouts) it is stacked with the others and shown by `data-on`; in the compact layout it
  // sits inline, right after its text.
  const visFor = (st: (typeof steps)[number], i: number, inline: boolean) => {
    if (!data) return null;
    // Inline, a picture plays when it is itself on screen, not when its step's text is
    if (inline) return <OnView key={st.id}>{(on, ref) => renderVis(st, on, true, ref)}</OnView>;
    return renderVis(st, active === i, false);
  };
  const renderVis = (st: (typeof steps)[number], on: boolean, inline: boolean, ref?: React.Ref<HTMLDivElement>) => {
    if (!data) return null;
                const pic =
                  st.id === 'question' ? (
                    <ChainMap data={data} />
                  ) : st.id === 'share' ? (
                    <ShareByYear data={data} timeline={timeline} on={on} />
                  ) : st.id === 'boroughs' ? (
                    <BoroughShare data={data} on={on} />
                  ) : st.id === 'inside' ? (
                    <BoroughSplit data={data} on={on} />
                  ) : st.id === 'brands' ? (
                    <BrandGrowth rows={brands} on={on} />
                  ) : st.id === 'closeup' ? (
                    <CloseUps data={data} on={on} />
                  ) : st.id === 'alike' ? (
                    <SimilarityPairs data={data} on={on} />
                  ) : st.id === 'conclusion' ? (
                    <ConclusionCheck data={data} was={was} brands={brands} />
                  ) : (
                    <SourceTimeline on={on} />
                  );
                const head = VIS_HEADS[st.id];
                return (
                  <div key={st.id} ref={ref} className={`sf-vis${head ? ' has-head' : ''}`} data-on={on ? '1' : '0'} aria-hidden={inline ? undefined : !on}>
                    {head && (
                      <div className="sf-vis-head">
                        <h3>{head.title}</h3>
                        {head.sub && <p>{head.sub}</p>}
                      </div>
                    )}
                    {pic}
                  </div>
                );
  };

  const prog = steps.length > 0 && (
            <div className="sf-story-prog">
              {/* A place setting: the logo's fork and knife with one plate per step. Finished plates are full, the current one is larger. */}
              <ol className="sf-story-dots" aria-label="Steps">
                <li aria-hidden="true">
                  <Cutlery kind="fork" className="sf-cutlery" />
                </li>
                {steps.map((s, i) => (
                  <li key={s.id}>
                    <button type="button" className={i < active ? 'is-done' : undefined} aria-current={active === i ? 'step' : undefined} aria-label={`Step ${i + 1}: ${s.title}`} onClick={() => go(i)}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle className="sf-plate-ring" cx="12" cy="12" r="10" />
                        <circle className="sf-plate-dish" cx="12" cy="12" r="5" />
                      </svg>
                    </button>
                  </li>
                ))}
                <li aria-hidden="true">
                  <Cutlery kind="knife" className="sf-cutlery" />
                </li>
              </ol>
            </div>
  );

  return (
    <main ref={pageRef} className={`sf-page sf-story${entering ? ' is-entering' : ''}`} style={stageH ? ({ ['--stage-h' as string]: `${stageH}px` } as React.CSSProperties) : undefined}>
      {compact && prog}
      <div className="sf-story-grid">
        <div className="sf-story-text">
          <header className="sf-story-intro">
            <p className="sf-landing-sub">Mapping the Same-ification of NYC, From Blank Street to 7th Street</p>
            <h1>Findings</h1>
          </header>
          {steps.length === 0 ? (
            <p className="sf-story-wait" aria-hidden="true">
              <span className="sf-skel" style={{ width: '100%', height: 18 }} />
              <span className="sf-skel" style={{ width: '80%', height: 18 }} />
            </p>
          ) : (
            steps.map((s, i) => (
              <section key={s.id} ref={(el) => {
                  stepRefs.current[i] = el;
                }} data-step={i} className={`sf-step${active === i ? ' is-active' : ''}`} aria-labelledby={`sf-step-${s.id}`}>
                <h2 id={`sf-step-${s.id}`}>{s.title}</h2>
                {s.body}
                {compact && visFor(s, i, true)}
              </section>
            ))
          )}
        </div>
        {!compact && (
        <div className="sf-story-stage">
          {data && (
            <>
              {steps.map((st, i) => visFor(st, i, false))}
            </>
          )}
          {!compact && prog}
        </div>
        )}
      </div>
    </main>
  );
}
