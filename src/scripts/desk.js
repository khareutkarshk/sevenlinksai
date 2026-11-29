// "What your agent sees": the queue on the left picks a conversation; each one plays once on the
// agent's screen (the message, the copilot's facts, its draft, the agent sending it, the reply, then
// resolved) and rests with everything shown. Without script, or with reduced motion, it rests resolved.
export function desk() {
  const root = document.querySelector('[data-desk]');
  if (!root) return;
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const panels = tabs.map((t) => root.querySelector('#' + t.getAttribute('aria-controls')));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const stop = () => { timers.forEach(clearTimeout); timers = []; };
  root.querySelectorAll('[data-tone]').forEach((t) => { t.dataset.start = t.textContent; });

  const show = (panel, n) => panel.querySelectorAll(`[data-step="${n}"]`).forEach((el) => el.classList.add('is-shown'));
  const settle = (panel) => {
    panel.querySelectorAll('[data-step]').forEach((el) => el.classList.add('is-shown'));
    panel.classList.remove('is-playing');
    panel.classList.add('is-resolved');
    const tone = panel.querySelector('[data-tone]');
    if (tone) { tone.textContent = 'Calm'; tone.classList.add('tone--calm'); }
  };
  const reset = (panel) => {
    panel.classList.remove('is-resolved');
    panel.querySelectorAll('[data-step]').forEach((el) => el.classList.remove('is-shown'));
    panel.querySelector('.draft__use')?.classList.remove('is-pressed');
    const tone = panel.querySelector('[data-tone]');
    if (tone) { tone.textContent = tone.dataset.start; tone.classList.toggle('tone--calm', tone.dataset.start === 'Calm'); }
  };
  const play = (panel) => {
    stop();
    if (still) { settle(panel); return; }
    reset(panel);
    panel.classList.add('is-playing');
    show(panel, 0);
    later(450, () => show(panel, 1));
    later(950, () => show(panel, 2));
    later(1550, () => show(panel, 3));
    later(2550, () => panel.querySelector('.draft__use')?.classList.add('is-pressed'));
    later(2800, () => { panel.querySelector('.draft__use')?.classList.remove('is-pressed'); show(panel, 4); });
    later(3550, () => show(panel, 5));
    later(4050, () => settle(panel));
  };

  const select = (i, focus = false) => {
    tabs.forEach((t, j) => {
      const on = i === j;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      panels[j].hidden = !on;
    });
    if (focus) tabs[i].focus();
    play(panels[i]);
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', (e) => {
      const keys = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
      if (!(e.key in keys)) return;
      e.preventDefault();
      select((keys[e.key] + tabs.length) % tabs.length, true);
    });
  });

  // every conversation rests resolved until the desk is about to come into view
  panels.forEach(settle);
  if (still || !('IntersectionObserver' in window)) return;
  const prepare = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    prepare.disconnect();
    if (entry.boundingClientRect.top < innerHeight * 0.8) return; // already on screen: leave it resolved
    const panel = panels.find((p) => !p.hidden) || panels[0];
    reset(panel);
    panel.classList.add('is-playing');
    show(panel, 0);
    const start = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      start.disconnect();
      play(panel);
    }, { threshold: 0.2 });
    start.observe(root);
  }, { rootMargin: '0px 0px 60% 0px', threshold: 0 });
  addEventListener('scroll', () => prepare.observe(root), { once: true, passive: true });
}
