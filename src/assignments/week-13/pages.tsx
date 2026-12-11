// Landing and Methodology pages.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { MIN_CHAIN_RESTAURANTS, MIN_RESTAURANTS, boroLabel, changeSummary, makeupEmbedding, num, pct, score, warmYear } from './data';
import type { Data } from './data';
import { LandingLoop } from './landing-loop';
import { AverageFigure, BandsFigure, CleaningFigure, ShareFigure, SimilarityFigure, TierFigure, WeightsFigure } from './method-figs';
import { Cutlery, Icon, LoadingMark, StateLink, useUrl } from './ui';
import type { Patch } from './ui';

export function Landing({ data, href }: { data: Data | null; href: (p: Patch) => string }) {
  const downRef = useRef<HTMLButtonElement>(null);
  // The arrow is for the first screen only: it goes once the page has moved
  useEffect(() => {
    const page = downRef.current?.closest('.sf-landing');
    if (!page) return;
    const onScroll = () => downRef.current?.toggleAttribute('data-gone', page.scrollTop > 40);
    page.addEventListener('scroll', onScroll, { passive: true });
    return () => page.removeEventListener('scroll', onScroll);
  }, []);
  // The map's "since 2022" lines need the 2022 recount, which is a big file. Start it once the landing page has settled, so it is
  // ready before anyone opens the map.
  useEffect(() => {
    if (!data) return;
    const t = window.setTimeout(() => warmYear(data, 2022), 2500);
    return () => window.clearTimeout(t);
  }, [data]);
  // Three real entry points, each a shareable link into the map
  const starts = useMemo(() => {
    if (!data) return [];
    const most = data.ranked[0];
    const E = data.ranked.length;
    let best = { i: 0, j: 1, s: -1 };
    // Two neighborhoods with one chain each can match perfectly by accident, so only places with 10 or more chains qualify
    const ok = (k: number) => data.ranked[k].chainBrands >= 10;
    for (let i = 0; i < E; i++) for (let j = i + 1; j < E; j++) if (ok(i) && ok(j) && data.sim[i * E + j] > best.s) best = { i, j, s: data.sim[i * E + j] };
    const a = data.ranked[best.i];
    const b = data.ranked[best.j];
    const chain = data.brands.find((x) => x.tier !== 'independent');
    const ch = changeSummary(data);
    return [
      ...(ch.total ? [{ to: href({ v: 'map', lens: 'change' }), title: 'What changed since 2022', text: 'Find out where chain share rose and fell.' }] : []),
      { to: href({ v: 'map', n: most.id }), title: `${most.name}, ${boroLabel(most.boro)}`, text: 'The highest chain share of any ranked neighborhood.' },
      ...(a && b && best.s >= 0 ? [{ to: href({ v: 'map', n: a.id, c: b.id, tab: 'shared' }), title: `${a.name} and ${b.name}`, text: 'The closest pair of neighborhoods in terms of chain similarity.' }] : []),
      ...(chain ? [{ to: href({ v: 'map', q: chain.name }), title: chain.name, text: 'The largest chain in NYC.' }] : []),
    ];
  }, [data, href]);
  return (
    <main className="sf-page sf-landing">
      <div className="sf-landing-text">
        <p className="sf-landing-sub">Mapping the Same-ification of NYC, From Blank Street to 7th Street</p>
        <h1>Are neighborhoods in NYC truly losing their unique identities?</h1>
        {data ? (
          <p className="sf-landing-lede">
            Have you ever taken the subway from one neighborhood to another and noticed the same storefronts? Inspired by{' '}
            <a className="sf-inline" href="https://theinfatuation.substack.com/p/thoughts-on-the-same-ification-of" target="_blank" rel="noreferrer">
              Infatuation NYC
            </a>
            , “same-ification” is the phenomenon that neighborhoods are losing what sets them apart as the same businesses open everywhere. This project maps that pattern, using restaurant inspection records from 2022 and 2026.
          </p>
        ) : (
          <p className="sf-landing-lede" aria-hidden="true">
            <span className="sf-skel" style={{ width: '100%', height: 18 }} />
            <span className="sf-skel" style={{ width: '92%', height: 18 }} />
            <span className="sf-skel" style={{ width: '60%', height: 18 }} />
          </p>
        )}
        <p className="sf-landing-actions">
          <StateLink to={href({ v: 'map' })} className="sf-btn is-primary is-large">
            Explore the Map
          </StateLink>
          <StateLink to={href({ v: 'story' })} className="sf-btn is-large">
            Findings
          </StateLink>
          <StateLink to={href({ v: 'method' })} className="sf-btn is-large">
            Methodology
          </StateLink>
        </p>
        {starts.length > 0 && (
          <section className="sf-starts" aria-labelledby="sf-starts-h">
            <h2 id="sf-starts-h">Places to start</h2>
            <ul>
              {starts.map((s) => (
                <li key={s.title}>
                  <StateLink to={s.to}>
                    <b>{s.title}</b>
                    <span>{s.text}</span>
                    <Icon name="arrow" size={16} />
                  </StateLink>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <div className="sf-landing-map">
        {data ? (
          <LandingLoop data={data} />
        ) : (
          <div className="sf-map is-loading">
            <LoadingMark />
          </div>
        )}
      </div>
      {/* Compact screens put the map first, so this says there is more below. It rests at the bottom of the screen and goes once you scroll. Desktop hides it. */}
      <button
        type="button"
        ref={downRef}
        className="sf-landing-down"
        aria-label="Scroll down to read more"
        onClick={(e) => {
          const page = e.currentTarget.closest('.sf-landing');
          page?.scrollTo({ top: page.clientHeight, behavior: 'smooth' });
        }}
      >
        <Icon name="down" size={26} />
      </button>
    </main>
  );
}

const DOHMH = 'https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j/about_data';
const KAGGLE = 'https://www.kaggle.com/datasets/minisam/new-york-city-restaurant-inspection20172021/data';
const ZILLOW ='https://github.com/chriswhong/nyc-neighborhood-boundaries';

const SECTIONS = [
  ['chain', 'What is a chain?'],
  ['brands', 'Cleaning brand names'],
  ['share', 'Chain share'],
  ['similarity', 'Similarity score'],
  ['rank', 'Ranking neighborhoods'],
  ['views', 'The other views'],
  ['sources', 'Data sources'],
  ['limits', 'Limitations'],
] as const;

export function Methodology({ data, mapHref, entering = false }: { data: Data | null; mapHref: string; entering?: boolean }) {
  const { href } = useUrl();
  const c = data?.city;
  // How much of the neighborhoods' differences the Makeup plot's two axes hold, worked out from the data so the text cannot go stale
  const makeup = useMemo(() => (data ? makeupEmbedding(data) : null), [data]);
  const held = makeup ? pct(makeup.axes[0].explained + makeup.axes[1].explained) : 'about 40%';
  const pageRef = useRef<HTMLElement>(null);
  // The limitation bullets cycle fork, knife, spoon straight through every list on the page, whichever section an item is in
  useEffect(() => {
    pageRef.current?.querySelectorAll<HTMLElement>('.sf-sources.is-cutlery li').forEach((li, i) => (li.dataset.cut = String(i % 3)));
  }, []);
  const [current, setCurrent] = useState<string>(SECTIONS[0][0]);
  // A link from another page can name a section (#similarity); open the page there
  const { hash } = useLocation();
  useEffect(() => {
    const id = hash.slice(1);
    if (!id) return;
    const t = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 60);
    return () => window.clearTimeout(t);
  }, [hash]);
  // A rail link marks its own section even when the sections after it are short enough to share the screen. The mark follows the
  // scroll again as soon as the reader scrolls or types something themselves.
  const picked = useRef<string | null>(null);
  // The section whose heading was last above the top third of the page is the one the rail marks
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const heads = SECTIONS.map(([id]) => root.querySelector<HTMLElement>(`#${id}`)).filter((el): el is HTMLElement => !!el);
    const update = () => {
      if (picked.current) {
        setCurrent(picked.current);
        return;
      }
      const line = root.getBoundingClientRect().top + root.clientHeight * 0.33;
      let id: string = SECTIONS[0][0];
      for (const h of heads) if (h.getBoundingClientRect().top <= line) id = h.id;
      if (root.scrollTop + root.clientHeight >= root.scrollHeight - 4) id = SECTIONS[SECTIONS.length - 1][0];
      setCurrent(id);
    };
    update();
    const release = () => {
      picked.current = null;
    };
    root.addEventListener('scroll', update, { passive: true });
    root.addEventListener('wheel', release, { passive: true });
    root.addEventListener('touchstart', release, { passive: true });
    root.addEventListener('pointerdown', release);
    window.addEventListener('keydown', release);
    window.addEventListener('resize', update);
    return () => {
      root.removeEventListener('wheel', release);
      root.removeEventListener('touchstart', release);
      root.removeEventListener('pointerdown', release);
      window.removeEventListener('keydown', release);
      root.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);
  // In the compact layout the contents are behind an icon; they open over the page and close when a section is chosen
  const [tocOpen, setTocOpen] = useState(false);
  useEffect(() => {
    if (!tocOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setTocOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tocOpen]);
  const jump = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    setTocOpen(false);
    picked.current = id;
    setCurrent(id);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  };
  return (
    <main ref={pageRef} className={`sf-page sf-method${entering ? ' is-entering' : ''}`}>
      <button type="button" className="sf-toc-toggle" aria-expanded={tocOpen} aria-controls="sf-toc-nav" aria-label={tocOpen ? 'Close the table of contents' : 'Open the table of contents'} onClick={() => setTocOpen((o) => !o)}>
        <Icon name={tocOpen ? 'x' : 'list'} size={20} />
      </button>
      {tocOpen && <div className="sf-toc-scrim" onClick={() => setTocOpen(false)} aria-hidden="true" />}
      <div className="sf-method-wrap">
      <nav className={`sf-toc${tocOpen ? ' is-open' : ''}`} id="sf-toc-nav" aria-label="On this page">
        <ol>
          {SECTIONS.map(([id, label], i) => (
            <li key={id}>
              <a href={`#${id}`} onClick={jump(id)} aria-current={current === id ? 'location' : undefined} className={i < SECTIONS.findIndex(([x]) => x === current) ? 'is-done' : undefined}>
                {/* The Findings plates: finished sections are full, the current one is larger with the pink dish */}
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle className="sf-plate-ring" cx="12" cy="12" r="10" />
                  <circle className="sf-plate-dish" cx="12" cy="12" r="5" />
                </svg>
                <span className="sf-toc-label" data-label={label}>
                  {label}
                </span>
              </a>
            </li>
          ))}
        </ol>
        <StateLink to={mapHref} className="sf-btn is-primary is-large sf-toc-cta">
          Explore the Map <Icon name="arrow" size={16} />
        </StateLink>
      </nav>
      <article>
        <p className="sf-landing-sub">Mapping the Same-ification of NYC, From Blank Street to 7th Street</p>
        <h1>Methodology</h1>

        <h2 id="chain">What is a chain?</h2>
        <p>
          In this project, a chain is defined as a restaurant brand with three or more locations. The threshold is set at 3 because two shops may happen to share a name but are not a chain. This is particularly true for local businesses that may have common words in their names. All restaurants with two or less locations are treated as independent shops.
        </p>
        <p>
          To differentiate between chains, they are further segmented into three tiers based on the number of locations they have in New York City. "Mini" chains have 3 to 9 locations, "mid-size" chains have 10 to 49 locations, and "big" chains have 50 or more locations. This tiering allows for a more nuanced analysis of the impact of chains on neighborhood identity. The segmentation is not arbitrary as several cut-offs were tested. The cut-offs separate chains that are extremely well-known, such as Dunkin and McDonald's into "big" chains and smaller but growing chains such as Panera or Blank Street into "mid-size chains".
        </p>
        <TierFigure data={data} />

        <h2 id="brands">Cleaning brand names</h2>
        <p>
          The NYC OpenData restaurant inspection file that the project sources data from lists each restaurant under the name it was registered with, so one brand can appear under varied spellings. During data preprocessing, these names are cleaned: e.g. case, store numbers, and legal endings such as LLC or INC are removed. A hand-checked alias list merges the variants of one brand, such as “Popeyes” and “Popeyes Louisiana Kitchen”. A co-branded store, such as “Dunkin / Baskin Robbins”, counts for the brand named first. A hand-checked list also keep common names, such as “Happy Garden”, and restaurants with short and/or common words apart. Restaurants are also assigned to the closest neighborhood boundary based on their coordinates. Variance is recognized in the data and you can read more about it in the{' '}
          <a href="#limits" onClick={jump('limits')}>
            limitations section
          </a>
          !
        </p>
        <CleaningFigure data={data} />

        <h2 id="share">Chain share</h2>
        <p>
          Chain share is the number of chain restaurants in a boundary (neighborhood, borough, city-wide) divided by the number of all of the restaurants in that boundary.
          {c && data ? ` Across the city the average figure is ${pct(c.chainShare)}. The median neighborhood is ${pct(c.medianShare)}.` : ''}
        </p>

        <ShareFigure data={data} />

        <h2 id="similarity">Similarity score</h2>
        <p>
          For every neighborhood, a list of its chains is created. Two neighborhoods are compared with cosine similarity, which measures how closely their lists match in makeup. The result runs from 0 to 100, where 0 means the two have no chain in common. The map offers two versions of the list:
        </p>
        <ul className="sf-sources is-numbered">
          <li>
            <b id="similarity-mix">Chain mix</b> (the default) counts locations. 100 means the same chains in the same proportions. A chain with five locations in a neighborhood counts for much more than a chain with one.
            {data ? ` The median neighborhood scores ${score(data.sims.mix.median)}.` : ''}
          </li>
          <li>
            <b id="similarity-overlap">Chain overlap</b> records each chain as present or absent. 100 means exactly the same chains, however many locations each has. The score is the number of chains the two neighborhoods share, divided by the square root of their two chain counts multiplied together.
            {data ? ` The median neighborhood scores ${score(data.sims.set.median)}.` : ''}
          </li>
        </ul>
        <WeightsFigure />
        <SimilarityFigure data={data} />
        <p>
          A neighborhood's own similarity score is the average of its scores against every other scored neighborhood. A high score means its chains are the ones found in many neighborhoods. Independent restaurants are left out of the calculation.
        </p>
        <AverageFigure data={data} />
        <p>
          Only neighborhoods with {MIN_CHAIN_RESTAURANTS} or more chain restaurants are scored to avoid skewed results. A neighborhood with a single Dunkin would count as entirely Dunkin and match highly with any neighborhood that is mostly Dunkin.
          {data ? ` ${num(data.ranked.length - data.simCount)} ranked neighborhoods fall under this floor. They keep their chain share and rank but have no similarity score, and they are left out of everyone else's average.` : ''}
        </p>

        <h2 id="rank">Ranking neighborhoods</h2>
        <p>
          {data ? `The neighborhood boundary file used in the project has ${num(data.nbhds.length)} neighborhoods. ${num(data.ranked.length)} of these neighborhoods have ${MIN_RESTAURANTS} or more restaurants and are ranked. ` : ''}
          Neighborhoods under the threshold are left out of rankings, medians, and similarity. This is because a single opening or closing would shift their statistics by several points.
        </p>
        <p>
          Rank 1 is the highest chain share. The map sorts ranked neighborhoods into five equal bands based on the 2026 data. The legend prints the range and count for every band.
        </p>
        <BandsFigure data={data} />

        <h2 id="views">The other views</h2>
        <h3 id="views-tier" className="has-cutlery">
          <StateLink to={href({ v: 'map', lens: 'tiers' })}>Tier</StateLink>
        </h3>
        <p>
          The Tier view draws the map four times, once for all chains and once for each tier: mini, mid-size, and big. Each map is split into five bands in a choropleth format, cut at the 20th, 40th, 60th, and 80th percentiles of that tier's shares across ranked neighborhoods in 2026, so each band holds about a fifth of them. Because the cut-offs are set separately for each map, they differ from one map to the next, and the same shade does not mean the same share on every map. The band edges are printed under the Mini, Mid-size, and Big maps, and the All chains map uses the key beside it. This shows where each kind of chain concentrates.
        </p>
        <h3 id="views-makeup" className="has-cutlery is-knife">
          <StateLink to={href({ v: 'map', lens: 'makeup' })}>Makeup</StateLink>
        </h3>
        <p>
          The Makeup view places every ranked neighborhood by what its restaurants are: the share that are independent and in each chain tier, the shares of the 12 most common cuisines, and one share for all other cuisines combined. It uses principal component analysis (PCA) to flatten these 17 measurements onto two axes. Dots near each other have a similar makeup. Each axis is a blend of many measurements, so the axes name the strongest ones. The two axes hold {held} of the differences between neighborhoods, so distance on the plot is a rough guide and dots that look close can still differ.
        </p>
        <h3 id="views-change" className="has-cutlery is-spoon">
          <StateLink to={href({ v: 'map', lens: 'change' })}>Change</StateLink>
        </h3>
        <p>
          The Change view shows three charts: chain share for the city and each borough year by year, the number of restaurants counted each year, and how far each neighborhood moved. Every year other than 2022 and 2026 is an estimate, explained under{' '}
          <a href="#limits" onClick={jump('limits')}>
            Limitations
          </a>
          .
        </p>

        <h2 id="sources">Data sources</h2>
        <ul className="sf-sources is-icons">
          <li>
            <span className="sf-source-icon">
              <Cutlery kind="fork" stretch className="sf-source-fork" />
            </span>
            <a href={DOHMH} target="_blank" rel="noreferrer">
              DOHMH New York City Restaurant Inspection Results
            </a>
            , NYC Open Data. One row per violation, reduced to one row per restaurant. The current figures use the file dated September 29, 2026. The 2022 figures use an earlier copy of the same file dated March 23, 2022 found on{' '}
            <a href={KAGGLE} target="_blank" rel="noreferrer">
              Kaggle
            </a>
            .
          </li>
          <li>
            <span className="sf-source-icon">
              <svg viewBox="-9 -26 18 26" aria-hidden="true">
                <path d="M0 0 C-3 -7 -9 -10 -9 -17 A9 9 0 1 1 9 -17 C9 -10 3 -7 0 0 Z" />
                <circle cx="0" cy="-17" r="3.2" className="sf-source-hole" />
              </svg>
            </span>
            <a href={ZILLOW} target="_blank" rel="noreferrer">
              Zillow neighborhood boundaries (2017)
            </a>
            , republished by Chris Whong under CC BY-SA 4.0. Each restaurant is assigned to the boundary that contains its coordinates.
          </li>
        </ul>

        <h2 id="limits">Limitations</h2>
        <h3 id="limits-data">What the data can show</h3>
        <ul className="sf-sources is-cutlery">
          <li>The NYC OpenData inspection file lists restaurants that are active on the day it is pulled, and is updated daily. It is a snapshot and past snapshots cannot be directly downloaded. </li>
          <li>This tool relies on comparing two snapshots, March 2022 and September 2026. Every other year, including the years before 2022, is an estimate. Restaurants are expected to be inspected at least once a year, and each snapshot holds up to three years of inspection history, which is why the data dates back to 2019. </li>
          <li>A restaurant counts as open from its first inspection on record to its last listing. Years before 2022 only include places still open in 2022, so treat them as a floor, not an actual count.</li>
          <li> Locations outside New York City are not currently accounted for in calculations, so a national brand with only two stores in NYC would be treated as independent. This also impacts the segmentation of chains with fewer locations in New York City than internationally. </li>
          <li>This project focuses on mapping restaurants. However, restaurants are only one kind of business. Storefronts of other business types may have different characteristics and behaviors and may contribute to the overall understanding of how NYC is changing. </li>
        </ul>
        <h3 id="limits-matching">How brands and places are matched</h3>
        <ul className="sf-sources is-cutlery">
          <li>Brand names are matched after cleaning (case, punctuation, store numbers, legal suffixes) and a manual alias list. Some variants will be missed and some unrelated shops merged.</li>
          <li>Zillow's boundaries are informal. NYC does not have a publicly available set of neighborhood boundaries. The city's official Neighborhood Tabulation Areas merge several neighborhoods and leave out many smaller ones that people use in everyday conversation.</li>
        </ul>

      </article>
      </div>
    </main>
  );
}
