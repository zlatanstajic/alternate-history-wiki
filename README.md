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

Each `data/timelines/<locale>/<slug>.txt`:

```
Timeline title

Created: 2026-01-01
Updated: 2026-01-01
Tags: politics, war

PART ONE: RECORDED HISTORY

<one or more paragraphs, one per line>

PART TWO: ALTERNATE HISTORY

<one or more paragraphs, one per line>
```

The filename (minus `.txt`) is the URL slug. `Created`, `Updated`, and `Tags`
are required metadata fields in both locales. `Tags` contains 2–4 unique IDs
from the canonical vocabulary in `src/lib/tags.ts`; labels and URL slugs are
localized by the UI. `sports` is the one tag with sub-categories (`motogp`,
`formula-1`, `football`, `basketball`, `tennis`): at most two per timeline, they
must follow `sports` directly on the `Tags:` line, and they count toward the 2–4
total. Optional sections are `TL;DR` and `NOTABLE FIGURES`.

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
root (`index.html`, timeline/person/tag indexes, and their detail routes);
Serbian lives under `sr/` with localized URL segments (`sr/hronologije/…`,
`sr/osobe/…`, `sr/oznake/…`). Tag routes are `/tags/<localized-slug>/` in
English and `/sr/oznake/<localized-slug>/` in Serbian; a sport sub-category
nests under its parent tag (`/tags/sports/formula-1/`,
`/sr/oznake/sport/formula-1/`). Plus a top-level `404.html` catch-all and
`.nojekyll`.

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
  on each client load with a pre-rendered fallback.
- Timelines listing page with client-side full-text keyword search,
  read/unread, date, canonical tag, and sport sub-category filters (one select per
  vocabulary level, stacked; choosing a sub-category selects its parent tag, and
  choosing a tag clears the sub-category),
  plus infinite scroll (24-item batch,
  auto-loading on scroll via IntersectionObserver, `<noscript>` full-list
  fallback for no-JS, visually-hidden keyboard "load more" control, and an
  end-of-list "all N loaded" indicator).
- Per-timeline page with created/updated dates, localized tag links, optional
  TL;DR, Part One, Part Two, optional Notable Figures, and mark-as-read button.
- Searchable Tags index derived from timeline metadata, with localized slugs
  and a pre-rendered detail page listing every timeline for each used tag. Each
  tag page carries the same search box and read/date filter rows as the Timelines
  listing (no tag/sub-category selects — the page is already one tag). Sport
  sub-categories are indented under Sports in the index (and searchable by their
  parent's name), dash-prefixed in the listing's tag filter, and cross-linked on
  the detail pages by matching label+chip rows ("Sub-categories" down, "Tag" up).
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
- Created/Updated dates are author-declared UTC-safe `YYYY-MM-DD` metadata in
  each timeline file.
- EN/SR UI language toggle; language persisted in `localStorage`.
- Mark-as-read state persisted in `localStorage` (`ahw:data`), shared
  across all pages. Filters (search, read, date, tag, sub-category) persist in
  the same blob and come back on your next visit when the URL carries no query of
  its own — saved separately per view, so the timelines listing, the people
  index, the tags index, and each individual tag page each remember their own. A "Reset filters"
  button clears the active filters, the query string, and that view's saved
  state.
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
