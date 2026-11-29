// The bar steps out of the way while reading down and comes back on the way up.
// On a phone it also opens and closes the menu.
export function header() {
  const bar = document.querySelector('[data-header]');
  if (!bar) return;
  const toggle = bar.querySelector('[data-menu-toggle]');
  const menu = bar.querySelector('[data-menu]');

  const setMenu = (open) => {
    if (!toggle || !menu) return;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Close' : 'Menu';
    menu.hidden = !open;
    if (open) bar.classList.remove('is-hidden');
  };
  toggle?.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  menu?.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') { setMenu(false); toggle.focus(); }
  });

  let last = scrollY;
  let ticking = false;
  const update = () => {
    ticking = false;
    const y = scrollY;
    const open = toggle?.getAttribute('aria-expanded') === 'true';
    const hide = !open && y > last && y > 320 && !bar.contains(document.activeElement);
    bar.classList.toggle('is-hidden', hide);
    last = y;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
}
