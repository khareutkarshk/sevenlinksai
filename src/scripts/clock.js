// Real local time on every board cell marked data-clock, and the part of the day where data-phase
// asks for it. Updates on the minute; the markup holds a sensible time for no-script readers.
const formats = new Map();
const parts = (tz) => {
  if (!formats.has(tz)) formats.set(tz, new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  return formats.get(tz).format(new Date());
};
const phase = (hour) => (hour < 5 ? 'Night' : hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : hour < 21 ? 'Evening' : 'Night');

export function clocks() {
  const times = document.querySelectorAll('[data-clock]');
  const phases = document.querySelectorAll('[data-phase]');
  if (!times.length && !phases.length) return;
  const tick = () => {
    times.forEach((el) => {
      const t = parts(el.dataset.clock);
      if (el.textContent !== t) el.textContent = t;
      el.setAttribute('datetime', t);
    });
    phases.forEach((el) => {
      const hour = parseInt(parts(el.dataset.phase), 10);
      el.textContent = `${phase(hour)} · agents on`;
    });
  };
  tick();
  setTimeout(() => { tick(); setInterval(tick, 60_000); }, 60_000 - (Date.now() % 60_000) + 50);
}
