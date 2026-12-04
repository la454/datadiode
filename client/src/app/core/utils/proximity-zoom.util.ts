/**
 * Proximity zoom (same idea as Learny): the navbar logo grows and glows as the cursor gets close to it
 * (full effect at the logo, none beyond RADIUS). Sets the CSS variables --zoom (scale) and --glow (0..1) on each target.
 */
const TARGETS = ['.dd-logowrap'];
const RADIUS = 220;      // px from the element's edge where the effect starts
const MAX_EXTRA = 0.22;  // +22% at the logo itself

export function startProximityZoom(): void {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let frame = 0;
  let x = 0, y = 0;

  const update = () => {
    frame = 0;
    for (const el of document.querySelectorAll<HTMLElement>(TARGETS.join(','))) {
      const r = el.getBoundingClientRect();
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const near = Math.max(0, 1 - Math.hypot(dx, dy) / RADIUS);
      el.style.setProperty('--zoom', String(1 + near * near * MAX_EXTRA));
      el.style.setProperty('--glow', String(near));
    }
  };
  const reset = () => {
    for (const el of document.querySelectorAll<HTMLElement>(TARGETS.join(','))) { el.style.setProperty('--zoom', '1'); el.style.setProperty('--glow', '0'); }
  };

  window.addEventListener('mousemove', e => {
    x = e.clientX; y = e.clientY;
    if (!frame) frame = requestAnimationFrame(update);
  }, { passive: true });
  document.addEventListener('mouseleave', reset);
}
