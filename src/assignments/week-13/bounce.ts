// Small touches of motion for the buttons of the app.
//  1. Every button gets a press-and-bounce when clicked. It uses the independent `scale`
//     property, so it never fights the transforms and transitions the buttons already have.
//  2. The buttons that remove something (the X on a chip, on a compare row, on the panel) let
//     the thing pop out first, then run their action. The pop-in on arrival is in app.css.
const TARGET = 'button, .sf-btn, [role="button"]';
// chart marks and table headers are controls too, but squashing them would shake the graphic
// the map's zoom and reset buttons stay still too
// the borough chip and its menu animate by opening, not by bouncing
const SKIP = '.sf-bar, .sf-table, .sf-zoom, .sf-scope, svg, [aria-disabled="true"]';
// remover button -> the element that should pop away
const REMOVERS: Array<[string, string]> = [
  ['.sf-chips li > .sf-chipbtn:not(.is-fixed)', 'li'],
  ['.sf-iconbtn[aria-label^="Remove "]', 'li'],
  ['.sf-panel .sf-iconbtn[aria-label^="Deselect "]', '.sf-panel-inner'],
];
const POP_MS = 200;

export function installBounce(): () => void {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return () => {};
  }
  let replaying = false;

  const onClickCapture = (e: MouseEvent) => {
    if (replaying || !(e.target instanceof Element)) return;
    for (const [sel, away] of REMOVERS) {
      const btn = e.target.closest<HTMLElement>(sel);
      if (!btn || !btn.closest('.sf')) continue;
      const gone = btn.closest<HTMLElement>(away);
      if (!gone) return;
      // hold the click, let the thing pop out, then send the same click on
      e.stopPropagation();
      e.preventDefault();
      if (gone.dataset.popping) return;
      gone.dataset.popping = '1';
      const anim = gone.animate(
        away === 'li'
          ? [
              { scale: '1', opacity: 1 },
              { scale: '1.12', opacity: 1, offset: 0.3 },
              { scale: '0.3', opacity: 0 },
            ]
          : [
              { scale: '1', opacity: 1 },
              { scale: '0.97', opacity: 0 },
            ],
        { duration: POP_MS, easing: 'ease-in', fill: 'forwards' },
      );
      const done = () => {
        delete gone.dataset.popping;
        replaying = true;
        btn.click();
        replaying = false;
        anim.cancel();
      };
      anim.addEventListener('finish', done, { once: true });
      anim.addEventListener('cancel', () => delete gone.dataset.popping, { once: true });
      return;
    }
  };

  const onClick = (e: MouseEvent) => {
    const hit = e.target instanceof Element ? e.target.closest<HTMLElement>(TARGET) : null;
    if (!hit || !hit.closest('.sf') || hit.matches(SKIP) || hit.closest(SKIP) || (hit as HTMLButtonElement).disabled) return;
    hit.animate(
      [{ scale: '1' }, { scale: '0.92', offset: 0.25 }, { scale: '1.05', offset: 0.6 }, { scale: '0.99', offset: 0.82 }, { scale: '1' }],
      { duration: 380, easing: 'ease-out' },
    );
  };

  document.addEventListener('click', onClickCapture, true);
  document.addEventListener('click', onClick);
  return () => {
    document.removeEventListener('click', onClickCapture, true);
    document.removeEventListener('click', onClick);
  };
}
