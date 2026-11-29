# sevenlinks.ai

The SevenLinks landing page, rebuilt from the live sevenlinks.ai (2026-11-29). Vite, plain HTML, CSS
and a little JavaScript; no framework.

```bash
pnpm install
pnpm dev        # http://localhost:5174
pnpm build      # dist/ (the page plus /privacy/ and /terms/)
pnpm preview    # serves dist/ on http://localhost:4174
```

Design context: `PRODUCT.md`, `.impeccable/surfaces/index-html.md`, `DESIGN.md`.

## Layout

- `index.html`: the page. Every action is a `mailto:jaffer@sevenlinks.ai` with a written subject and
  body, as on the live site; there is no form backend.
- `privacy/`, `terms/`: the live site's legal text, word for word.
- `src/styles/`: `tokens.css` (colour, type, spacing), `base.css`, `page.css` (sections), `desk.css`
  (the agent's desk, a working interface fragment under `[data-ui]`).
- `src/scripts/`: reveals, the header, the live clocks, the desk's conversations, the count-up.
- `public/media/`: web images built by `scripts/media.py`; `public/og.jpg` by `scripts/og.sh`.
- `docs/BRIEF.md`: what is true about SevenLinks, the argument of the page, the copy and the design
  decisions. `docs/photos.md`: the iStock files to license and how to swap them in.

## Before launch

1. License the files in `docs/photos.md`, drop them into `media-src/licensed/`, run `pnpm media` and
   `./scripts/og.sh`. Until then the page shows watermarked iStock previews.
2. Confirm the sample conversations in "What your agent sees" (fictional brands and people) and
   send real client quotes to replace the example quote.
3. Confirm the four figures (91%, 4.8, 40%, 2M+) are current; they come from the live site.
