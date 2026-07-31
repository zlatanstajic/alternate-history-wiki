# Alternate History Wiki

Static web app that browses alternate-history timelines in
`data/timelines/<locale>/*.txt`. Built with React + TypeScript + Vite with
static-site pre-rendering. All content is baked into static HTML at build
time — zero runtime dependencies. The UI chrome is localized (English and
Serbian); article prose is not translated.

## Table of Contents

- [Content format](#content-format)
- [Build](#build)
- [Testing](#testing)
- [Features](#features)
- [Deploy](#deploy)
- [Contributing](#contributing)
- [License](#license)

---

## Content format

Each `data/timelines/<locale>/<slug>.txt` (only `en` exists in v1):

```
UPPERCASE TITLE

PART ONE: RECORDED HISTORY

<one or more paragraphs, one per line>

PART TWO: ALTERNATE HISTORY

<one or more paragraphs, one per line>
```

The filename (minus `.txt`) is the URL slug. Optional sections: `TL;DR` and
`NOTABLE FIGURES`.

After adding new NOTABLE FIGURES, run `npm run fetch:bios` to pull their
Wikipedia bios into `data/people/` and commit the resulting JSON (see
`data/people/overrides.json` for title overrides / skip entries).

If a timeline has a Serbian translation, add its `"en-slug": "sr-slug"` entry
to `data/timelines/pairs.json` (`null` = English-only) and run `npm run gen:seo`.
That regenerates the EN↔SR hreflang pair maps in `src/lib/seo.ts` from the
manifest plus the paired files' NOTABLE FIGURES lists — the timeline map is the
manifest verbatim and the person map is derived automatically, so neither is
hand-edited. `npm run gen:seo:check` is a drift guard (a Vitest test also fails
if the maps go stale).

[⬆ back to top](#table-of-contents)

---

## Build

```sh
npm install              # install once
npm run build            # build dist/ with pre-rendered static pages
npm run preview          # serve locally, http://localhost:4173
```

Emits `dist/` with extensionless routes per language. English lives at the
root (`index.html`, `timelines/index.html`, `timelines/<slug>/index.html`,
`people/index.html`, `people/<slug>/index.html`); Serbian lives under `sr/`
with localized URL segments (`sr/hronologije/…`, `sr/osobe/…`). Plus a
top-level `404.html` catch-all and `.nojekyll`.

[⬆ back to top](#table-of-contents)

---

## Testing

Vitest with v8 coverage. A 90% line-coverage gate is enforced.

```sh
npm test                 # run the suite once
npm run test:watch       # watch mode
npm run test:coverage    # run with coverage; exits non-zero if lines < 90%
```

`vitest.config.ts` is standalone (React plugin only; it deliberately omits the
`timelines-data` virtual-module plugin, which reads disk at load). Tests live
in a top-level `tests/` folder mirroring the `src/` structure (e.g.
`tests/lib/parse.test.ts`, `tests/pages/Timelines.test.tsx`). Test files are
typed against `tsconfig.test.json` (jest-dom + Vitest globals) and excluded
from the build `tsc` pass.

Two gates run `npm run test:coverage`:
- `.husky/pre-commit` — a failing or sub-90 run aborts the commit.
- `.github/workflows/pages.yml` — runs before `npm run build`; a failing run
  aborts the deploy.

[⬆ back to top](#table-of-contents)

---

## Features

- Home page with 3 random timeline picks and 3 random people picks, refreshed
  at build time.
- Timelines listing page with client-side full-text keyword search,
  read/unread filter, date filter, and infinite scroll (24-item batch,
  auto-loading on scroll via IntersectionObserver, `<noscript>` full-list
  fallback for no-JS, visually-hidden keyboard "load more" control, and an
  end-of-list "all N loaded" indicator).
- Per-timeline page with created/updated dates, optional TL;DR, Part One, Part
  Two, optional Notable Figures, and mark-as-read button.
- People index derived from timelines' NOTABLE FIGURES at build time, with a
  name-search / infinite-scroll listing page and a per-person page. Serbian latin names
  fold to ASCII so spelling variants merge (e.g. Milošević/Milosevic).
- Per-person Wikipedia bio + portrait, stored as committed JSON under
  `data/people/<lang>/` and fetched manually with `npm run fetch:bios`
  (idempotent; never runs at build time — builds are fully offline). SR bios
  from Cyrillic sr.wikipedia are transliterated to Serbian Latin on fetch so
  they match the sr-Latn chrome (redundant native-script glosses that fold to
  the same Latin word, e.g. `Lunjevica (Lunjevica)`, are collapsed). People
  without saved bio data render without the bio block.
- Created/Updated dates derived from filesystem `birthtime`/`mtime` at build
  time (not git history).
- EN/SR UI language toggle; language persisted in `localStorage`.
- Mark-as-read state persisted in `localStorage` (`ahw:data`), shared
  across all pages.
- Dark mode support via `prefers-color-scheme` plus an explicit theme toggle.

[⬆ back to top](#table-of-contents)

---

## Deploy

Pushing to `main`/`master` runs `.github/workflows/pages.yml`, which installs
dependencies, builds `dist/`, and deploys to GitHub Pages. Enable Pages once
under **Settings > Pages > Source: GitHub Actions**. All links are relative, so
the site works under the project subpath `/<repo>/`.

[⬆ back to top](#table-of-contents)

---

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to propose a change.

[⬆ back to top](#table-of-contents)

---

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE.md) file for details.

[⬆ back to top](#table-of-contents)
