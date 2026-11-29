// Entrances that never hide content by default. An element is only prepared (moved out of place)
// when it is about to scroll into view, then settles once it is on screen. Anything the visitor has
// not approached stays fully visible, so a capture, a crawler or a failed script sees the whole page.
export function reveals() {
  const targets = [...document.querySelectorAll('[data-reveal]')];
  if (!targets.length || !('IntersectionObserver' in window)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const show = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      show.unobserve(e.target);
      requestAnimationFrame(() => requestAnimationFrame(() => e.target.classList.add('is-in')));
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0 }); // 0, because a clipped stage has no visible area yet

  const prepare = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      prepare.unobserve(e.target);
      // only things still below the fold get an entrance; anything already on screen just stays
      if (e.boundingClientRect.top > innerHeight * 0.94) e.target.classList.add('is-before');
      show.observe(e.target);
    }
  }, { rootMargin: '0px 0px 50% 0px', threshold: 0 });

  // nothing is prepared until the visitor actually scrolls: a page that is captured, crawled or
  // simply read without scrolling shows every section as it is
  addEventListener('scroll', () => targets.forEach((el) => prepare.observe(el)), { once: true, passive: true });
}
