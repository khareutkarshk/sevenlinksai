# sevenlinks.ai

Read these before changing anything:

- `PRODUCT.md`: product truth (who buys, what is true, what may never be invented).
- `.impeccable/surfaces/index-html.md`: the landing page's direction contract, "The floor at 3 a.m."
  (chosen by the user on 2026-11-29 through Impeccable's decision round).
- `DESIGN.md` + `.impeccable/design.json`: the visual system, written from the built page.
- `docs/photos.md`: the iStock files to license and how to swap them in.

The page is a night shift on a Mumbai contact-center floor: night navy drenches the page, lit by lamp
amber (board labels, clocks), screen white (copy), the logo's blue (the one action) and resolved green
(inside the product UI only). One family, Anek by Ek Type: Latin for the page, its condensed width
for board numerals, its Devanagari for Hindi. Imagery is real night-shift photography of Indian agents.

- Work with Impeccable (`.claude/skills/impeccable`): its craft floor holds (no eyebrows, no gradient
  text, no one-sided border bars, real SVG icons, display ≤ 96px, tracking ≥ -0.04em, content visible
  by default).
- Motion never hides content by default: entrances are armed only after the visitor's first scroll
  and only for elements still below the fold (`src/scripts/reveal.js`).
- Verify with `impeccable first-viewport http://localhost:4174/ --thesis ".stage--hero" --action ".hero__copy .pill--blue" --figures-supplied`
  and `impeccable detect --json dist/index.html dist/assets/*.css` on the production build.
- Screenshots from the user's own Chrome (browser-use) are colour-shifted by the display profile
  (blue renders violet); judge colour from headless sRGB captures.
