// Small figures for the Methodology page. They use the Findings page's chart styling (sf-vis-* text and marks, the sf-fp-* chain strips and
// the tier colors) at a size that sits between paragraphs.
import { useMemo } from 'react';
import type { ReactNode } from 'react';
import {
  BOROS,
  MIN_CHAIN_RESTAURANTS,
  MIN_RESTAURANTS,
  SNAPSHOT_YEARS,
  TIERS,
  YEARS,
  boroLabel,
  classOf,
  makeBreaks,
  num,
  pct,
  score,
  simBetween,
} from './data';
import type { Data } from './data';
import { similarPairs } from './story';

const W = 560;
// One teal-green step per borough, picked so boroughs that touch differ in lightness
const BORO_FILL = [
  'var(--ramp-4)',
  'var(--ramp-2)',
  'var(--ramp-3)',
  'var(--ramp-1)',
  'var(--ramp-5)',
];

function Figure({
  title,
  sub,
  source = '2026 Data',
  children,
}: {
  title?: string;
  sub?: ReactNode;
  source?: string | false;
  children: ReactNode;
}) {
  return (
    <figure className="sf-mf">
      {title && (
        <figcaption className="sf-mf-head">
          <p className="sf-mf-title">{title}</p>
          {sub && <p className="sf-mf-sub">{sub}</p>}
        </figcaption>
      )}
      {children}
      {source && <p className="sf-mf-source">{source}</p>}
    </figure>
  );
}

const TIER_CLASS: Record<string, string> = {
  mini_chain: 'is-mini',
  chain: 'is-mid',
  big_chain: 'is-big',
};

// The four tiers: the citywide locations that set the tier, and the share of restaurants in it
export function TierFigure({ data }: { data: Data | null }) {
  const rowH = 34;
  const L = 150;
  const R = 52;
  const max = data ? Math.max(...TIERS.map((t) => data.city.shares[t.key])) : 1;
  return (
    <Figure title="Chains are segmented into four tiers">
      <svg
        className="sf-vis-svg sf-mf-svg"
        viewBox={`0 0 ${W} ${TIERS.length * rowH + 4}`}
        role="img"
        aria-label={`Share of restaurants by tier. ${data ? TIERS.map((t) => `${t.label}, ${t.range} locations, ${pct(data.city.shares[t.key])}`).join('; ') : ''}`}
      >
        {TIERS.map((t, i) => {
          const y = i * rowH + 2;
          const v = data ? data.city.shares[t.key] : 0;
          const w = ((W - L - R) * v) / max;
          return (
            <g key={t.key}>
              <text x={0} y={y + 14} className="sf-vis-label">
                {t.label.replace(' chain', '')}
              </text>
              <text x={0} y={y + 28} className="sf-vis-sub">
                {t.key === 'independent' ? '1 or 2 locations' : `${t.range} locations`}
              </text>
              <rect
                x={L}
                y={y + 4}
                width={Math.max(0, w)}
                height={22}
                rx={3}
                className={`sf-vis-bar ${TIER_CLASS[t.key] ?? ''}`}
                style={t.key === 'independent' ? { fill: t.token } : undefined}
              />
              <text x={L + w + 8} y={y + 20} className="sf-vis-value">
                {data ? pct(v) : ''}
              </text>
            </g>
          );
        })}
      </svg>
    </Figure>
  );
}

// Chain share as a count: ten restaurants with three chains, then the five boroughs
export function ShareFigure({ data }: { data: Data | null }) {
  const rows = data
    ? BOROS.map((b) => ({ b, s: data.boroByKey.get(b)?.chainShare ?? null })).filter(
        (r): r is { b: string; s: number } => r.s !== null,
      )
    : [];
  const dotsH = 52;
  const rowH = 22;
  const top = dotsH + 56;
  const L = 110;
  const R = 48;
  const x = (v: number) => L + v * (W - L - R);
  const city = data?.city.chainShare ?? 0;
  const H = top + rows.length * rowH + 4;
  return (
    <Figure
      title="Chain share breakdown"
      sub="For example, out of 10 restaurants in a boundary, 3 chains are marked in pink. In this particular boundary, the chain share would be 30%."
    >
      <svg
        className="sf-vis-svg sf-mf-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Example: 3 chain restaurants out of 10 is a chain share of 30%. ${rows.map((r) => `${boroLabel(r.b)} ${pct(r.s)}`).join(', ')}.`}
      >
        {Array.from({ length: 10 }, (_, i) => (
          <circle
            key={i}
            cx={14 + i * 32}
            cy={18}
            r={12}
            className={i < 3 ? 'sf-mf-chain' : 'sf-mf-indie'}
          />
        ))}
        <text x={14 + 10 * 32 + 6} y={14} className="sf-vis-value">
          3 ÷ 10
        </text>
        <text x={14 + 10 * 32 + 6} y={32} className="sf-vis-sub">
          = 30% chain share
        </text>
        <text x={0} y={dotsH + 24} className="sf-vis-title">
          Borough chain shares
        </text>
        {rows.map((r, i) => {
          const y = top + i * rowH;
          return (
            <g key={r.b}>
              <text x={0} y={y + 15} className="sf-vis-label">
                {boroLabel(r.b)}
              </text>
              <rect
                x={L}
                y={y + 3}
                width={Math.max(2, x(r.s) - L)}
                height={14}
                rx={3}
                className="sf-vis-bar"
              />
              <text x={x(r.s) + 8} y={y + 15} className="sf-vis-value">
                {pct(r.s)}
              </text>
            </g>
          );
        })}
        {rows.length > 0 && (
          <g>
            <line
              x1={x(city)}
              x2={x(city)}
              y1={top - 2}
              y2={top + rows.length * rowH}
              className="sf-mf-cityline"
            />
            <text x={x(city)} y={top - 6} textAnchor="middle" className="sf-vis-tick">
              City {pct(city)}
            </text>
          </g>
        )}
      </svg>
    </Figure>
  );
}

// Two real pairs, one close and one far, drawn as the Findings page draws them
export function SimilarityFigure({ data }: { data: Data | null }) {
  const COLS = 24;
  const picks = useMemo(() => {
    if (!data) return [];
    const all = similarPairs(data);
    return [all[0], all[all.length - 1]].filter(Boolean);
  }, [data]);
  const strips = useMemo(
    () =>
      data
        ? picks.map((p) => {
            const cols = data.brands
              .filter((br) => br.tier !== 'independent')
              .map((br) => ({
                name: br.name,
                a: br.nbhds.get(p.a.id) ?? 0,
                b: br.nbhds.get(p.b.id) ?? 0,
              }))
              .filter((c) => c.a + c.b > 0);
            const shared = cols.filter((c) => c.a > 0 && c.b > 0).length;
            const top = cols.sort((x, y) => y.a + y.b - (x.a + x.b)).slice(0, COLS);
            return { top, shared, max: Math.max(1, ...top.flatMap((c) => [c.a, c.b])) };
          })
        : [],
    [data, picks],
  );
  if (!data || !picks.length) return null;
  const rowH = 104;
  const cw = W / COLS;
  const sh = 20;
  const shade = (v: number, max: number) => 0.25 + 0.75 * Math.sqrt(v / max);
  return (
    <Figure
      title="Chain mix scores are cosine similarity on location counts"
      sub="Each column is a chain, darker for more locations. A green tie means both neighborhoods have it."
    >
      <svg
        className="sf-vis-svg sf-mf-svg"
        viewBox={`0 0 ${W} ${picks.length * rowH}`}
        role="img"
        aria-label={`Two pairs of neighborhoods. ${picks.map((p, i) => `${p.a.name} and ${p.b.name}, ${score(p.s)} out of 100, ${strips[i].shared} chains in both`).join('; ')}.`}
      >
        {picks.map((p, i) => {
          const y = i * rowH;
          const st = strips[i];
          return (
            <g key={p.a.id + p.b.id}>
              <text x={0} y={y + 24} className="sf-vis-bignum sf-mf-num">
                {score(p.s)}
              </text>
              <text x={50} y={y + 16} className="sf-vis-label sf-fp-names">
                <tspan className="sf-fp-ink-a">{p.a.name}</tspan>
                <tspan> and </tspan>
                <tspan className="sf-fp-ink-b">{p.b.name}</tspan>
              </text>
              <text x={50} y={y + 32} className="sf-vis-sub">
                {i === 0 ? 'The closest pair in the city' : 'The pair furthest apart'} · {st.shared}{' '}
                {st.shared === 1 ? 'chain' : 'chains'} in both
              </text>
              {st.top.map((c, k) => {
                const cx = k * cw;
                return (
                  <g key={c.name}>
                    {c.a > 0 && c.b > 0 && (
                      <line
                        x1={cx + cw / 2}
                        x2={cx + cw / 2}
                        y1={y + 42 + sh}
                        y2={y + 50 + sh}
                        className="sf-fp-tie"
                      />
                    )}
                    <rect
                      x={cx + 1}
                      y={y + 42}
                      width={cw - 2}
                      height={sh}
                      rx="2"
                      className={c.a ? 'sf-fp-a' : 'sf-fp-none'}
                      fillOpacity={c.a ? shade(c.a, st.max) : undefined}
                    />
                    <rect
                      x={cx + 1}
                      y={y + 50 + sh}
                      width={cw - 2}
                      height={sh}
                      rx="2"
                      className={c.b ? 'sf-fp-b' : 'sf-fp-none'}
                      fillOpacity={c.b ? shade(c.b, st.max) : undefined}
                    />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </Figure>
  );
}

// The same three chains in two neighborhoods, scored both ways
export function WeightsFigure() {
  const chains = [
    { name: 'Dunkin', a: 5, b: 1 },
    { name: 'Subway', a: 1, b: 5 },
    { name: 'Chipotle', a: 1, b: 1 },
  ];
  const dot = chains.reduce((s, c) => s + c.a * c.b, 0);
  const na = Math.sqrt(chains.reduce((s, c) => s + c.a * c.a, 0));
  const nb = Math.sqrt(chains.reduce((s, c) => s + c.b * c.b, 0));
  const mix = dot / (na * nb);
  const shared = chains.filter((c) => c.a && c.b).length;
  const overlap = shared / Math.sqrt(chains.length * chains.length);
  const rowH = 46;
  const L = 86;
  const bw = 20;
  const max = 5;
  const H = chains.length * rowH + 4;
  return (
    <Figure
      source={false}
      title="Chains are weighted by amount"
      sub="For example, both neighborhoods could have all three chains but in different amounts."
    >
      <div className="sf-mf-split">
        <svg
          className="sf-vis-svg sf-mf-svg"
          viewBox={`0 0 ${W * 0.62} ${H}`}
          role="img"
          aria-label={`Neighborhood A has Dunkin 5, Subway 1, Chipotle 1. Neighborhood B has Dunkin 1, Subway 5, Chipotle 1.`}
        >
          {chains.map((c, i) => {
            const y = i * rowH + 2;
            const sc = (W * 0.62 - L - 24) / max;
            return (
              <g key={c.name}>
                <text x={0} y={y + bw + 3} className="sf-vis-label">
                  {c.name}
                </text>
                <rect
                  x={L}
                  y={y}
                  width={c.a * sc}
                  height={bw - 2}
                  rx={3}
                  className="sf-fp-a-solid"
                />
                <rect
                  x={L}
                  y={y + bw}
                  width={c.b * sc}
                  height={bw - 2}
                  rx={3}
                  className="sf-fp-b-solid"
                />
                <text x={L + c.a * sc + 6} y={y + 12} className="sf-vis-sub">
                  A {c.a}
                </text>
                <text x={L + c.b * sc + 6} y={y + bw + 12} className="sf-vis-sub">
                  B {c.b}
                </text>
              </g>
            );
          })}
        </svg>
        <dl className="sf-mf-scores">
          <div>
            <dt>Chain mix</dt>
            <dd>{score(mix)}</dd>
          </div>
          <div>
            <dt>Chain overlap</dt>
            <dd>{score(overlap)}</dd>
          </div>
        </dl>
      </div>
    </Figure>
  );
}

// How many neighborhoods fall in each size band, with the floor marked
export function FloorFigure({ data }: { data: Data | null }) {
  const f = MIN_RESTAURANTS;
  const edges = [0, Math.round(f / 4), Math.round(f / 2), f, f * 2, f * 4, f * 8];
  const bins = useMemo(() => {
    if (!data) return [];
    return edges.map((lo, i) => {
      const hi = i + 1 < edges.length ? edges[i + 1] : Infinity;
      return { lo, hi, n: data.nbhds.filter((n) => n.n >= lo && n.n < hi).length, under: hi <= f };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  if (!data) return null;
  const L = 8;
  const T = 40;
  const B = 38;
  const H = 204;
  const plotH = H - T - B;
  const slot = (W - L * 2) / bins.length;
  const bw = slot * 0.66;
  const max = Math.max(1, ...bins.map((b) => b.n));
  const under = bins.filter((b) => b.under).reduce((s, b) => s + b.n, 0);
  const fx = L + slot * bins.findIndex((b) => !b.under);
  return (
    <Figure
      title="Neighborhoods by number of restaurants"
      sub={`${num(under)} of ${num(data.nbhds.length)} neighborhoods fall under the ${f}-restaurant floor. They are hatched on the map and left out of rankings.`}
    >
      <svg
        className="sf-vis-svg sf-mf-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Neighborhoods by restaurant count. ${bins.map((b) => `${b.lo} to ${Number.isFinite(b.hi) ? b.hi - 1 : 'more'}: ${b.n}`).join('; ')}. The floor is ${f}.`}
      >
        <defs>
          <pattern
            id="sf-mf-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill="var(--paper-2)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--line-strong)" strokeWidth="2" />
          </pattern>
        </defs>
        <line x1={L} x2={W - L} y1={T + plotH} y2={T + plotH} className="sf-vis-axis" />
        {bins.map((b, i) => {
          const h = (b.n / max) * plotH;
          const x = L + slot * i + (slot - bw) / 2;
          return (
            <g key={b.lo}>
              <rect
                x={x}
                y={T + plotH - h}
                width={bw}
                height={h}
                rx={3}
                className={b.under ? 'sf-mf-under' : 'sf-vis-bar'}
                fill={b.under ? 'url(#sf-mf-hatch)' : undefined}
              />
              <text
                x={x + bw / 2}
                y={T + plotH - h - 6}
                textAnchor="middle"
                className="sf-vis-value"
              >
                {b.n}
              </text>
              <text x={x + bw / 2} y={T + plotH + 16} textAnchor="middle" className="sf-vis-tick">
                {Number.isFinite(b.hi) ? `${b.lo}–${b.hi - 1}` : `${b.lo}+`}
              </text>
            </g>
          );
        })}
        <line x1={fx} x2={fx} y1={T - 20} y2={T + plotH + 4} className="sf-mf-cityline" />
        <text x={fx + 6} y={T - 24} className="sf-vis-tick">
          Floor: {f} restaurants
        </text>
        <text x={W / 2} y={H - 6} textAnchor="middle" className="sf-vis-sub">
          Restaurants in the neighborhood
        </text>
      </svg>
    </Figure>
  );
}

// The five map bands: how chain share spreads across the ranked neighborhoods, cut where the map changes color
export function BandsFigure({ data }: { data: Data | null }) {
  const calc = useMemo(() => {
    if (!data) return null;
    const shares = data.ranked.map((n) => n.chainShare);
    if (!shares.length) return null;
    const breaks = makeBreaks(shares);
    const counts = [0, 0, 0, 0, 0];
    for (const s of shares) counts[classOf(s, breaks)]++;
    const top = Math.max(0.05, Math.ceil(Math.max(...shares) * 20) / 20);
    const STEP = 0.02;
    const bins = new Array<number>(Math.ceil(top / STEP)).fill(0);
    for (const s of shares) bins[Math.min(bins.length - 1, Math.floor(s / STEP))]++;
    return { breaks, counts, bins, top, total: shares.length };
  }, [data]);
  if (!calc) return null;
  const { breaks, counts, bins, top, total } = calc;
  const L = 8;
  const R = 8;
  const T = 52;
  const B = 36;
  const H = 214;
  const plotH = H - T - B;
  const plotW = W - L - R;
  const xOf = (v: number) => L + (v / top) * plotW;
  const slot = plotW / bins.length;
  const max = Math.max(1, ...bins);
  const edges = [0, ...breaks, top];
  return (
    <Figure
      title="The map's five bands"
      sub={`Each bar counts neighborhoods with that chain share. The bands are cut so each holds about a fifth of the ${num(total)} ranked neighborhoods, so they are narrow where neighborhoods are bunched and wide where they are spread out.`}
    >
      <svg
        className="sf-vis-svg sf-mf-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Chain share of ${total} ranked neighborhoods in five bands. ${counts.map((c, i) => `Band ${i + 1}: ${c} neighborhoods, from ${Math.round(edges[i] * 100)} to ${Math.round(edges[i + 1] * 100)} percent`).join('; ')}.`}
      >
        <line x1={L} x2={W - R} y1={T + plotH} y2={T + plotH} className="sf-vis-axis" />
        {bins.map((c, i) => {
          const mid = (i + 0.5) * STEP_OF(top, bins.length);
          const band = classOf(mid, breaks);
          const h = (c / max) * plotH;
          return (
            <rect
              key={i}
              x={L + slot * i + 0.5}
              y={T + plotH - h}
              width={slot - 1}
              height={h}
              rx={1.5}
              className={`c${band}`}
              fill="var(--c)"
            />
          );
        })}
        {breaks.map((b, i) => (
          <g key={i}>
            <line
              x1={xOf(b)}
              x2={xOf(b)}
              y1={T - 14}
              y2={T + plotH + 4}
              className="sf-mf-cityline"
            />
            <text x={xOf(b)} y={T + plotH + 18} textAnchor="middle" className="sf-vis-tick">
              {Math.round(b * 100)}%
            </text>
          </g>
        ))}
        {counts.map((c, i) => (
          <text
            key={i}
            x={(xOf(edges[i]) + xOf(edges[i + 1])) / 2}
            y={T - 24}
            textAnchor="middle"
            className="sf-vis-value"
          >
            {c}
          </text>
        ))}
        <text x={L} y={T + plotH + 18} className="sf-vis-tick">
          0%
        </text>
        <text x={W - R} y={T + plotH + 18} textAnchor="end" className="sf-vis-tick">
          {Math.round(top * 100)}%
        </text>
        <text x={W / 2} y={H - 4} textAnchor="middle" className="sf-vis-sub">
          Chain share of restaurants
        </text>
      </svg>
    </Figure>
  );
}
const STEP_OF = (top: number, n: number) => top / n;

// Real names from the inspection file: spellings of one brand merged, and a name shared by unrelated shops kept apart
export function CleaningFigure({ data }: { data: Data | null }) {
  const calc = useMemo(() => {
    if (!data) return null;
    const pop = data.brands.find((b) => b.name === 'Popeyes');
    const hg = data.brands.filter((b) => /happy garden/i.test(b.name));
    if (!pop || !hg.length) return null;
    const counts = new Map<string, number>();
    for (const pl of pop.places) {
      const k = pl.name.toUpperCase();
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const spellings = [...counts].sort((a, b) => b[1] - a[1]);
    const shops = hg.reduce((t, b) => t + b.total, 0);
    const boros = new Set(hg.flatMap((b) => Object.keys(b.boros)));
    const spots = hg.flatMap((b) => b.places.map((pl) => [pl.x, pl.y] as const));
    const bx = data.nbhds.flatMap((n) => [n.bounds[0][0], n.bounds[1][0]]);
    const by = data.nbhds.flatMap((n) => [n.bounds[0][1], n.bounds[1][1]]);
    const box = {
      x0: Math.min(...bx),
      x1: Math.max(...bx),
      y0: Math.min(...by),
      y1: Math.max(...by),
    };
    return { pop, spellings, shops, boros: boros.size, spots, box };
  }, [data]);
  if (!calc) return null;
  const { pop, spellings, shops, boros, spots, box } = calc;
  const SHOW = 5;
  const shown = spellings.slice(0, SHOW);
  const more = spellings.length - shown.length;
  const rowH = 22;
  const L = 214;
  const barMax = 105;
  const top1 = 34;
  const max = Math.max(1, ...shown.map((r) => r[1]));
  const rows = shown.length + (more > 0 ? 1 : 0);
  const y0 = top1;
  const y1 = top1 + rows * rowH - 4;
  const ym = (y0 + y1) / 2;
  const bx = L + barMax + 44;
  const p2 = y1 + 40;
  // the city as a small map: every Happy Garden is a dot, and they are spread over the boroughs
  const mapTop = p2 + 32;
  const mapH = 180;
  const k = mapH / (box.y1 - box.y0);
  const mapW = (box.x1 - box.x0) * k;
  const H = mapTop + mapH + 6;
  // both graphics sit in the middle of the card: the spellings block runs from 0 to about bx + 96, the map is mapW wide
  const off1 = Math.max(0, (W - (bx + 96)) / 2);
  const offMap = (W - mapW) / 2;
  return (
    <Figure>
      <svg
        className="sf-vis-svg sf-mf-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${pop.name} is written ${spellings.length} ways in the inspection file, such as ${shown
          .slice(0, 3)
          .map((r) => r[0])
          .join(
            ', ',
          )}. They are merged into one brand with ${pop.total} locations. Happy Garden is the name of ${shops} unrelated restaurants in ${boros} boroughs, so it is not a chain.`}
      >
        <text x={0} y={14} className="sf-vis-title">
          One brand can have many spellings in the raw data
        </text>
        <g transform={`translate(${off1} 0)`}>
          {shown.map(([name, n], i) => {
            const y = top1 + i * rowH;
            const w = Math.max(3, (n / max) * barMax);
            return (
              <g key={name}>
                <text x={0} y={y + 14} className="sf-vis-sub">
                  {name}
                </text>
                <rect x={L} y={y + 3} width={w} height={14} rx={3} className="sf-vis-bar" />
                <text x={L + w + 6} y={y + 15} className="sf-vis-value">
                  {n}
                </text>
              </g>
            );
          })}
          {more > 0 && (
            <text x={0} y={top1 + shown.length * rowH + 14} className="sf-vis-sub">
              ...
            </text>
          )}
          <path d={`M ${bx} ${y0} H ${bx + 10} V ${y1} H ${bx}`} className="sf-mf-bracket" />
          <line x1={bx + 10} x2={bx + 30} y1={ym} y2={ym} className="sf-mf-bracket" />
          <text x={bx + 70} y={ym - 2} textAnchor="middle" className="sf-vis-bignum sf-mf-num">
            {pop.total}
          </text>
          <text x={bx + 70} y={ym + 16} textAnchor="middle" className="sf-vis-sub">
            locations
          </text>
        </g>

        <text x={0} y={p2} className="sf-vis-title">
          <tspan x={0}>
            One name can also have multiple locations but be completely unrelated,
          </tspan>
          <tspan x={0} dy={18}>
            such as “Happy Garden”
          </tspan>
        </text>
        <g transform={`translate(${offMap - box.x0 * k} ${mapTop - box.y0 * k}) scale(${k})`}>
          {BOROS.map((b, i) => (
            <g key={b} className="sf-mf-boro" style={{ fill: BORO_FILL[i], stroke: BORO_FILL[i] }}>
              {data!.nbhds
                .filter((n) => n.boro === b)
                .map((n) => (
                  <path key={n.id} d={n.path} />
                ))}
            </g>
          ))}
          {[...spots]
            .sort((a, b) => a[1] - b[1])
            .map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y}) scale(${0.85 / k})`}>
                <path
                  d="M0 0 C-3 -7 -9 -10 -9 -17 A9 9 0 1 1 9 -17 C9 -10 3 -7 0 0 Z"
                  className="sf-mf-pin"
                />
                <circle cx={0} cy={-17} r={3.2} className="sf-mf-pinhole" />
              </g>
            ))}
        </g>
      </svg>
    </Figure>
  );
}

// Which years are measured and which are estimated
export function YearsFigure() {
  const L = 24;
  const R = 24;
  const y = 22;
  const slot = (W - L - R) / (YEARS.length - 1);
  return (
    <Figure
      source="2019 - 2026 Data"
      title="Where each year's numbers come from"
      sub="Two years are counted from full inspection files. The others are estimated from inspection dates."
    >
      <svg
        className="sf-vis-svg sf-mf-svg"
        viewBox={`0 0 ${W} 84`}
        role="img"
        aria-label="2022 and 2026 are measured from inspection files. 2019 to 2021 and 2023 to 2025 are estimated."
      >
        <line x1={L} x2={W - R} y1={y} y2={y} className="sf-vis-axis" />
        {YEARS.map((year, i) => {
          const real = SNAPSHOT_YEARS.has(year);
          const x = L + i * slot;
          return (
            <g key={year}>
              <circle
                cx={x}
                cy={y}
                r={real ? 10 : 6}
                className={real ? 'sf-vis-dot is-real' : 'sf-vis-dot'}
              />
              <text
                x={x}
                y={y + 30}
                textAnchor="middle"
                className={`sf-vis-tick${real ? ' is-strong' : ''}`}
              >
                {year}
              </text>
            </g>
          );
        })}
        <g transform="translate(0, 72)">
          <circle cx="6" cy="-4" r="6" className="sf-vis-dot is-real" />
          <text x="18" y="0" className="sf-vis-sub">
            Measured
          </text>
          <circle cx="100" cy="-4" r="5" className="sf-vis-dot" />
          <text x="112" y="0" className="sf-vis-sub">
            Estimated
          </text>
        </g>
      </svg>
    </Figure>
  );
}

// One neighborhood's scores against every other scored neighborhood, and the average that becomes its own score
export function AverageFigure({ data }: { data: Data | null }) {
  const calc = useMemo(() => {
    if (!data) return null;
    const scored = data.ranked.filter((n) => n.simOk);
    const n = scored.find((x) => x.name === 'Financial District') ?? scored[0];
    if (!n) return null;
    const vals = scored.filter((o) => o.id !== n.id).map((o) => simBetween(data, n, o) ?? 0);
    const BINS = 20;
    const bins = new Array<number>(BINS).fill(0);
    for (const s of vals) bins[Math.min(BINS - 1, Math.floor(s * BINS))]++;
    return { n, bins, mean: vals.reduce((a, b) => a + b, 0) / vals.length, count: vals.length };
  }, [data]);
  if (!calc) return null;
  const { n, bins, mean, count } = calc;
  const L = 8;
  const R = 8;
  const T = 40;
  const B = 36;
  const H = 190;
  const plotH = H - T - B;
  const slot = (W - L - R) / bins.length;
  const max = Math.max(1, ...bins);
  const mx = L + mean * (W - L - R);
  return (
    <Figure
      title="A neighborhood's score is its average against all others"
      sub={`This graph shows the ${n.name}'s scores against the other ${count} scored neighborhoods. Its similarity score is ${score(mean)}, the average of all ${count} comparisons.`}
    >
      <svg
        className="sf-vis-svg sf-mf-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${n.name}'s similarity scores against ${count} other neighborhoods, from 0 to 100. Their average is ${score(mean)}.`}
      >
        <line x1={L} x2={W - R} y1={T + plotH} y2={T + plotH} className="sf-vis-axis" />
        {bins.map((c, i) => {
          const h = (c / max) * plotH;
          return (
            <rect
              key={i}
              x={L + slot * i + 1}
              y={T + plotH - h}
              width={slot - 2}
              height={h}
              rx={2}
              className="sf-vis-bar"
            />
          );
        })}
        {[0, 25, 50, 75, 100].map((t) => (
          <text
            key={t}
            x={L + (t / 100) * (W - L - R)}
            y={T + plotH + 16}
            textAnchor={t === 0 ? 'start' : t === 100 ? 'end' : 'middle'}
            className="sf-vis-tick"
          >
            {t}
          </text>
        ))}
        <line x1={mx} x2={mx} y1={T - 14} y2={T + plotH} className="sf-mf-cityline" />
        <text
          x={mx + (mean > 0.7 ? -6 : 6)}
          y={T - 20}
          textAnchor={mean > 0.7 ? 'end' : 'start'}
          className="sf-vis-value"
        >
          Average: {score(mean)}
        </text>
        <text x={W / 2} y={H - 4} textAnchor="middle" className="sf-vis-sub">
          Score against another neighborhood. Each bar counts neighborhoods in a 5-point range.
        </text>
      </svg>
    </Figure>
  );
}

// How many ranked neighborhoods have each number of chain restaurants, with the scoring floor marked
export function ChainFloorFigure({ data }: { data: Data | null }) {
  const f = MIN_CHAIN_RESTAURANTS;
  const edges = [...Array.from({ length: f }, (_, i) => i), f, f * 2, f * 4, f * 8];
  const bins = useMemo(() => {
    if (!data) return [];
    return edges.map((lo, i) => {
      const hi = i + 1 < edges.length ? edges[i + 1] : Infinity;
      return {
        lo,
        hi,
        n: data.ranked.filter((x) => x.chainCount >= lo && x.chainCount < hi).length,
        under: hi <= f,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  if (!data) return null;
  const label = (b: { lo: number; hi: number }) =>
    !Number.isFinite(b.hi) ? `${b.lo}+` : b.hi - b.lo === 1 ? String(b.lo) : `${b.lo}–${b.hi - 1}`;
  const L = 8;
  const T = 40;
  const B = 38;
  const H = 204;
  const plotH = H - T - B;
  const slot = (W - L * 2) / bins.length;
  const bw = slot * 0.66;
  const max = Math.max(1, ...bins.map((b) => b.n));
  const under = bins.filter((b) => b.under).reduce((s, b) => s + b.n, 0);
  const fx = L + slot * bins.findIndex((b) => !b.under);
  return (
    <Figure
      title={`Neighborhoods need ${f} or more chain restaurants to be scored`}
      sub={`${num(under)} of ${num(data.ranked.length)} ranked neighborhoods fall under the floor. They have no similarity score and are left out of everyone else's average.`}
    >
      <svg
        className="sf-vis-svg sf-mf-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Ranked neighborhoods by chain restaurant count. ${bins.map((b) => `${label(b)}: ${b.n}`).join('; ')}. The floor is ${f}.`}
      >
        <line x1={L} x2={W - L} y1={T + plotH} y2={T + plotH} className="sf-vis-axis" />
        {bins.map((b, i) => {
          const h = (b.n / max) * plotH;
          const x = L + slot * i + (slot - bw) / 2;
          return (
            <g key={b.lo}>
              <rect
                x={x}
                y={T + plotH - h}
                width={bw}
                height={h}
                rx={3}
                className={b.under ? 'sf-mf-under' : 'sf-vis-bar'}
                fill={b.under ? 'url(#sf-mf-hatch)' : undefined}
              />
              <text
                x={x + bw / 2}
                y={T + plotH - h - 6}
                textAnchor="middle"
                className="sf-vis-value"
              >
                {b.n}
              </text>
              <text x={x + bw / 2} y={T + plotH + 16} textAnchor="middle" className="sf-vis-tick">
                {label(b)}
              </text>
            </g>
          );
        })}
        <line x1={fx} x2={fx} y1={T - 20} y2={T + plotH + 4} className="sf-mf-cityline" />
        <text x={fx + 6} y={T - 24} className="sf-vis-tick">
          Floor: {f} chain restaurants
        </text>
        <text x={W / 2} y={H - 6} textAnchor="middle" className="sf-vis-sub">
          Chain restaurants in the neighborhood
        </text>
      </svg>
    </Figure>
  );
}
