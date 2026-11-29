// The outcomes board counts up once. The real figures are the default; a figure is zeroed only while
// it is still off screen and about to arrive, then it counts up when it is seen.
export function counts() {
  const els = [...document.querySelectorAll('[data-count]')];
  if (!els.length || matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const fmt = (el, v) => v.toFixed(Number(el.dataset.decimals || 0));
  const run = (el) => {
    const to = parseFloat(el.dataset.count);
    const start = performance.now();
    const frame = (now) => {
      const p = Math.min(1, (now - start) / 1100);
      el.textContent = fmt(el, to * (1 - Math.pow(1 - p, 4)));
      if (p < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };
  const show = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { show.unobserve(e.target); if (e.target.dataset.armed) run(e.target); }
  }, { threshold: 0.6 });
  const prepare = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      prepare.unobserve(e.target);
      if (e.boundingClientRect.top > innerHeight) { e.target.dataset.armed = '1'; e.target.textContent = fmt(e.target, 0); }
      show.observe(e.target);
    }
  }, { rootMargin: '0px 0px 50% 0px', threshold: 0 });
  addEventListener('scroll', () => els.forEach((el) => prepare.observe(el)), { once: true, passive: true });
}
