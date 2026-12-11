// Small shared pieces: icons, URL state, disclosure, size hook.
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useHref, useLocation, useNavigate, useSearchParams } from 'react-router';

const ICONS: Record<string, ReactNode> = {
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  reset: (
    <>
      <path d="M4 9V4M4 4h5M20 15v5M20 20h-5" />
      <path d="M4 4l6 6M20 20l-6-6" />
    </>
  ),
  chevron: <path d="M9 6l6 6-6 6" />,
  layers: <path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5" />,
  down: <path d="M6 9l6 6 6-6" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeWidth="2.2" />,
  link: (
    <>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </>
  ),
  swap: <path d="M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" />,
  grip: <path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" strokeWidth="2.6" />,
  compare: <path d="M9 4v16M15 4v16M4 8h5M4 16h5M15 8h5M15 16h5" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" />,
  pause: <path d="M8 5v14M16 5v14" />,
  sort: <path d="M8 5v14M8 19l-3-3M8 5l3 3M16 19V5M16 5l-3 3M16 19l3-3" />,
  pin: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </>
  ),
  // Bars with a magnifying glass in front: the bars are cut away around the lens so the glass reads as sitting on top of them
  findings: (
    <>
      <mask id="sf-icon-findings" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <rect width="24" height="24" fill="#fff" />
        <circle cx="16" cy="8" r="5.9" fill="#000" />
      </mask>
      <path d="M4.5 20.5V12M9.5 20.5V7M14.5 20.5V12" mask="url(#sf-icon-findings)" />
      <circle cx="16" cy="8" r="4.2" />
      <path d="M19.1 11.1l2.9 3.2" />
    </>
  ),
  method: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5" />
      <circle cx="12" cy="7.6" r="0.6" fill="currentColor" />
    </>
  ),
};
export function Icon({ name, size = 18 }: { name: keyof typeof ICONS | string; size?: number }) {
  return (
    <svg className="sf-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

// App state lives in the URL so any view can be shared. The page is the path (/map, /findings, /methodology, and / for the home page);
// everything else (a picked neighborhood, the year, filters) stays in the query string. `set` merges a patch into the query; null or '' removes a key.
export type Patch = Record<string, string | null>;
export type View = 'home' | 'map' | 'story' | 'method';
const VIEW_PATH: Record<Exclude<View, 'home'>, string> = { map: 'map', story: 'findings', method: 'methodology' };
const PATH_VIEW: Record<string, View> = { map: 'map', findings: 'story', methodology: 'method' };
const OLD_VIEW: Record<string, View> = { map: 'map', story: 'story', method: 'method' }; // the earlier ?v= links
export function useUrl() {
  const [sp, setSp] = useSearchParams();
  const { pathname } = useLocation();
  const old = OLD_VIEW[sp.get('v') ?? ''];
  const view: View = PATH_VIEW[pathname.replace(/^\/|\/$/g, '')] ?? old ?? 'home';
  const set = useCallback(
    (patch: Patch, replace = false) => {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === null || v === '') next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace },
      );
    },
    [setSp],
  );
  // The address of a page: `v` in the patch picks the page, the rest goes in the query. It is relative to the app's base address.
  const href = useCallback(
    (patch: Patch, keep: string[] = ['example', 'hideSidebar']) => {
      const next = new URLSearchParams();
      for (const k of keep) {
        const v = sp.get(k);
        if (v !== null) next.set(k, v);
      }
      for (const [k, v] of Object.entries(patch)) if (v && k !== 'v') next.set(k, v);
      const page = patch.v && patch.v in VIEW_PATH ? VIEW_PATH[patch.v as keyof typeof VIEW_PATH] : '';
      const qs = next.toString();
      return `/${page}${qs ? `?${qs}` : ''}`;
    },
    [sp],
  );
  return { sp, set, href, view, oldView: old ?? null };
}

// A link that changes URL state without a page load, and still works as a real link (new tab, copy address)
export function StateLink({ to, className, children, onNavigate, ...rest }: { to: string; className?: string; children: ReactNode; onNavigate?: () => void } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const navigate = useNavigate();
  const address = useHref(to);
  return (
    <a
      href={address}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        navigate(to);
        onNavigate?.();
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

export function Disclosure({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="sf-disclosure">
      <summary>
        <Icon name="chevron" size={14} />
        {summary}
      </summary>
      <div className="sf-disclosure-body">{children}</div>
    </details>
  );
}

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const fn = () => setOn(m.matches);
    fn();
    m.addEventListener('change', fn);
    return () => m.removeEventListener('change', fn);
  }, [query]);
  return on;
}

export function Tabs<T extends string>({ value, onChange, tabs, label }: { value: T; onChange: (v: T) => void; tabs: { key: T; label: string }[]; label: string }) {
  const onKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.key === value);
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = tabs[(i + d + tabs.length) % tabs.length];
    onChange(next.key);
    (e.currentTarget.querySelector(`[data-tab="${next.key}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div className="sf-tabs" role="tablist" aria-label={label} onKeyDown={onKey}>
      {tabs.map((t) => (
        <button key={t.key} type="button" role="tab" data-tab={t.key} aria-selected={t.key === value} tabIndex={t.key === value ? 0 : -1} onClick={() => onChange(t.key)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

// A number whose changing characters roll: the old one slides out and the new one slides in, up when the number
// rises and down when it falls. Characters that stay the same stay still, so going from 2022 to 2023, or 22% to 21%,
// moves only the last digit. Characters are matched from the right, where the ones place is, so 9% to 10% lines up.
// Screen readers get the plain text.
const firstNumber = (t: string) => {
  const m = t.match(/\d[\d,]*\.?\d*/);
  return m ? Number(m[0].replace(/,/g, '')) : NaN;
};
export function RollNumber({ value }: { value: string }) {
  const [cur, setCur] = useState(value);
  const [gen, setGen] = useState(0);
  const [dir, setDir] = useState<'up' | 'down'>('up');
  const [ghosts, setGhosts] = useState<Record<number, string>>({}); // by place from the right: 0 is the last character
  const [keys, setKeys] = useState<Record<number, string>>({});
  if (value !== cur) {
    const out: Record<number, string> = {};
    const k = { ...keys };
    const n = value.length;
    for (let j = 0; j < n; j++) {
      const old = cur[cur.length - 1 - j];
      if (old !== value[n - 1 - j]) {
        out[j] = old ?? '';
        k[j] = `${j}-${gen + 1}`; // a new key remounts that character, which restarts its animation
      }
    }
    const was = firstNumber(cur);
    const now = firstNumber(value);
    setCur(value);
    setDir(now >= was || Number.isNaN(now) || Number.isNaN(was) ? 'up' : 'down');
    setGen(gen + 1);
    setGhosts(out);
    setKeys(k);
  }
  useEffect(() => {
    if (!Object.keys(ghosts).length) return;
    const t = window.setTimeout(() => setGhosts({}), 800); // longer than the slowest roll (the KPI figures), so none is cut short
    return () => window.clearTimeout(t);
  }, [ghosts]);
  return (
    <span className="sf-rollnum" data-dir={dir}>
      <span className="sf-sr">{value}</span>
      <span className="sf-rolldigits" aria-hidden="true">
        {value.split('').map((ch, i) => {
          const j = value.length - 1 - i;
          return (
            <span className="sf-rolldigit" key={keys[j] ?? `${j}-0`}>
              {ghosts[j] ? <span className="sf-rolldigit-out">{ghosts[j]}</span> : null}
              <span className={j in ghosts ? 'sf-rolldigit-in' : undefined}>{ch}</span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

// Where the pointer is inside an element, in that element's own CSS pixels (not on-screen pixels).
// The interface is drawn with the CSS zoom property. Under it, getBoundingClientRect reports on-screen pixels while layout sizes,
// and everything drawn from them, are in zoomed pixels. The ratio of the two is the zoom, so dividing by it puts the pointer back
// in the space the page is laid out in. With no zoom the ratio is 1 and nothing changes.
export function localPoint(e: { clientX: number; clientY: number }, el: Element, layoutW: number, layoutH: number) {
  const r = el.getBoundingClientRect();
  const sx = r.width && layoutW ? layoutW / r.width : 1;
  const sy = r.height && layoutH ? layoutH / r.height : 1;
  return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
}

// The logo, pulsing, for the places that wait on data. The label is read aloud; the picture itself is decoration.
export function LoadingMark({ label }: { label?: string }) {
  return (
    <div className="sf-loading-center">
      <img className="sf-loading-mark" src={`${import.meta.env.BASE_URL}sameification-on-light.svg`} alt="" aria-hidden="true" />
      {label && (
        <p className="sf-loading-note" role="status">
          {label}
        </p>
      )}
    </div>
  );
}

// The fork and the knife from the logo, drawn once. The logo and the Findings progress row both use these, so they always match.
// Both are in the logo's 64-unit space. `maskId` must be unique in the page because the fork's tine gaps are a mask.
function ForkShape({ fill, maskId }: { fill: string; maskId: string }) {
  return (
    <>
      <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
        <rect width="64" height="64" fill="#fff" />
        <path d="M5.5 10V19.6a0.7 0.7 0 0 0 1.4 0V10Z" fill="#000" />
        <path d="M9.1 10V19.6a0.7 0.7 0 0 0 1.4 0V10Z" fill="#000" />
      </mask>
      <g transform="translate(0.8 0)">
        <g fill={fill} mask={`url(#${maskId})`}>
          <rect x="3.3" y="11" width="2.2" height="12" rx="1.1" />
          <rect x="6.9" y="11" width="2.2" height="12" rx="1.1" />
          <rect x="10.5" y="11" width="2.2" height="12" rx="1.1" />
          <path d="M3.3 17H12.7V23C12.7 27.3 10.25 28.5 10.25 32V49.75A2.25 2.25 0 0 1 5.75 49.75V32C5.75 28.5 3.3 27.3 3.3 23Z" />
        </g>
      </g>
    </>
  );
}
function KnifeShape({ fill }: { fill: string }) {
  return (
    <g fill={fill}>
      <path d="M52.25 34V12.4C52.25 10.4 53.6 9.8 54.8 10.6C59 13.4 60 24 57.3 31.5L56.75 34Z" />
      <rect x="52.25" y="30" width="4.5" height="22" rx="2.25" />
    </g>
  );
}
// Just the fork or just the knife, cropped tight, in the text color
export function Cutlery({ kind, className, stretch = false }: { kind: 'fork' | 'knife'; className?: string; stretch?: boolean }) {
  return (
    <svg className={className} preserveAspectRatio={stretch ? 'none' : undefined} viewBox={kind === 'fork' ? '3 9 11 44' : '51.5 9 8.5 44'} aria-hidden="true">
      {kind === 'fork' ? <ForkShape fill="currentColor" maskId="sf-cutlery-fork-gaps" /> : <KnifeShape fill="currentColor" />}
    </svg>
  );
}

// The logo drawn inline, so the fork, plate and knife can move on their own. It is the same drawing as public/sameification-on-dark.svg.
const TILES = [-19, -11, -3, 5, 13];
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" width="40" height="40" aria-hidden="true">
      <defs>
        <clipPath id="sf-logo-plate">
          <circle cx="32" cy="32" r="11" />
        </clipPath>
      </defs>
      <g className="sf-logo-fork">
        <ForkShape fill="#c9e4ca" maskId="sf-logo-fork-gaps" />
      </g>
      <g className="sf-logo-knife">
        <KnifeShape fill="#c9e4ca" />
      </g>
      <g className="sf-logo-plate">
        <circle cx="32" cy="32" r="15.5" fill="none" stroke="#c9e4ca" strokeWidth="3.5" />
        <g clipPath="url(#sf-logo-plate)">
          <g className="sf-logo-tiles" transform="translate(32 32) rotate(-29)">
            {TILES.flatMap((y) => TILES.map((x) => <rect key={`${x},${y}`} x={x} y={y} width="6" height="6" rx="1.2" fill={x === 5 && y === -3 ? '#bb87a0' : '#87bba2'} />))}
          </g>
        </g>
        {/* A happy face that shows in the middle of the plate only while the logo is hopping */}
        <g className="sf-logo-face" fill="none" stroke="#f3f8f5" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          {/* Tilted a little, in an inner group because the animation owns the outer group's transform */}
          <g transform="rotate(-14 32 31.5)">
            <path d="M25.6 27.4l3.4 2.1-3.4 2.1M38.4 27.4l-3.4 2.1 3.4 2.1" />
            <path d="M27.8 34.2a4.2 4.2 0 0 0 8.4 0" />
          </g>
        </g>
      </g>
    </svg>
  );
}

/* The small question mark that says a label has an explanation */
export function HelpIcon() {
  return (
    <svg className="sf-kpi-help" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M6.2 6.3a1.9 1.9 0 1 1 2.7 1.7c-.6.3-.9.7-.9 1.3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="8" cy="11.5" r=".85" fill="currentColor" />
    </svg>
  );
}

/* The question mark and its tooltip. The tooltip opens while the pointer is on the icon (or the tooltip, so a link inside can be
   clicked) and stays open after a click or tap until the next click elsewhere or Escape. It is positioned against the nearest
   positioned ancestor, so the caller decides where it sits. */
export function HelpTip({ children, label }: { children: ReactNode; label: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <span className={`sf-help-wrap${open ? ' is-open' : ''}`} ref={ref}>
      <button type="button" className="sf-help" aria-label={`About ${label}`} aria-expanded={open} aria-describedby={id} onClick={() => setOpen((o) => !o)}>
        <HelpIcon />
      </button>
      <span className="sf-kpi-tip" role="tooltip" id={id}>
        {children}
      </span>
    </span>
  );
}

/* A control's label with the question mark beside it */
export function CtlLabel({ label, tip, section }: { label: string; tip: string; section: string }) {
  const { href } = useUrl();
  return (
    <span className="sf-ctl-label is-help">
      {label}
      <HelpTip label={label}>
        {tip}{' '}
        <StateLink to={`${href({ v: 'method' })}#${section}`} className="sf-tip-link">
          Learn more in the methodology section.
        </StateLink>
      </HelpTip>
    </span>
  );
}
