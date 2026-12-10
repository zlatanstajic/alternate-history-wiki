# Alternate History Wiki

[![CI and Pages](https://github.com/zlatanstajic/alternate-history-wiki/actions/workflows/pages.yml/badge.svg)](https://github.com/zlatanstajic/alternate-history-wiki/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE.md)
[![Coverage: 90%+](https://img.shields.io/badge/Coverage-90%25%2B-brightgreen.svg)](https://github.com/zlatanstajic/alternate-history-wiki/actions)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![TypeScript 7](https://img.shields.io/badge/TypeScript-7-3178C6.svg)](https://www.typescriptlang.org/)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF.svg)](https://vite.dev/)

> Recorded history, reimagined.

A React and TypeScript static-site generator for alternate-history timelines. Each timeline is a plain-text file that pairs a recorded-history account with a counterfactual one; the build parses those files, derives the people and tag sections from their metadata, and pre-renders every route to static HTML for GitHub Pages.

<img src="assets/img/og-image.png" alt="Alternate History Wiki social preview" width="100%">

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Install](#install)
  - [Requirements](#requirements)
  - [Local Setup](#local-setup)
- [Usage](#usage)
- [Content Format](#content-format)
  - [Metadata Fields](#metadata-fields)
  - [Section Markers](#section-markers)
  - [Adding a Timeline](#adding-a-timeline)
- [Routes](#routes)
- [Testing](#testing)
  - [Pre-commit Hook](#pre-commit-hook)
- [Continuous Integration](#continuous-integration)
- [Open Graph Image](#open-graph-image)
- [Contributing](#contributing)
- [Code of Conduct](#code-of-conduct)
- [Security](#security)
- [License](#license)

---

## Features

- **Plain-text content:** Add a timeline by committing one `.txt` file; no database, CMS, or code change is involved.
- **Two-part articles:** Every timeline pairs a recorded-history section with an alternate-history section, plus an optional summary and cast list.
- **Static pre-rendering:** Every route is rendered to HTML at build time, so content is readable without JavaScript.
- **Derived people index:** Person pages are built from the notable figures named in timelines, with spelling variants folded together so `Milošević` and `Milosevic` merge.
- **Wikipedia bios:** Person pages carry a committed Wikipedia extract and credited hotlinked portrait, fetched by a manual script rather than at build time. Portraits without established reuse terms are withheld.
- **Canonical tags:** Timelines are tagged from a fixed vocabulary of 17 IDs, which drives a tag index, per-tag listings, and one level of sport sub-categories.
- **Client-side search and filters:** The timeline listing searches full article text and filters by read state, recency, tag, and sub-category; each list view remembers its own filters.
- **Infinite scroll:** Lists load in batches of 24 as you scroll, with a keyboard control and a no-JavaScript fallback list.
- **Read tracking:** Mark timelines as read; the state persists in `localStorage` and is shared across every page.
- **Bilingual interface:** English and Serbian chrome with localized URL segments and hreflang metadata; article prose itself is not translated.
- **Per-page SEO:** Meta descriptions, canonical URLs, Open Graph and Twitter cards, JSON-LD, and `sitemap.xml` are generated per route.
- **Dark mode:** Follows `prefers-color-scheme` with an explicit toggle.

[⬆ back to top](#table-of-contents)

---

## Tech Stack

- **Frontend:** React 19 and TypeScript 7
- **Build:** Vite 8 with a custom virtual module that loads content at build time, plus a `react-dom/server` pre-render step
- **Content:** Plain-text files under [`data/timelines/`](data/timelines) and committed JSON under [`data/people/`](data/people)
- **Testing:** Vitest and Testing Library with v8 coverage, gated at 90% lines
- **Hosting:** GitHub Pages via GitHub Actions
- **Tooling:** Husky pre-commit hook; Pillow for the Open Graph image

[⬆ back to top](#table-of-contents)

---

## Install

### Requirements

- Node.js 24 with npm; [`.nvmrc`](.nvmrc) pins the version, and CI reads the same file
- Python 3 with [Pillow](https://pypi.org/project/pillow/), only to regenerate the [Open Graph image](#open-graph-image)

There is no database, no `.env` file, and no external service. The build makes no network calls and works fully offline.

### Local Setup

```bash
git clone https://github.com/zlatanstajic/alternate-history-wiki.git
cd alternate-history-wiki
npm install
```

`npm install` also installs the Husky [pre-commit hook](#pre-commit-hook) through npm's `prepare` script.

[⬆ back to top](#table-of-contents)

---

## Usage

```bash
npm run dev        # Vite dev server, http://localhost:5173
npm run build      # type-check, bundle, and pre-render into dist/
npm run preview    # serve the built site, http://localhost:4173
```

`npm run build` runs `tsc`, then `vite build`, then [`scripts/prerender.ts`](scripts/prerender.ts). It prints the per-language route counts and the number of sitemap URLs it emitted; treat that summary as authoritative, since the totals move with the content.

The live site is at <https://zlatanstajic.github.io/alternate-history-wiki/>.

[⬆ back to top](#table-of-contents)

---

## Content Format

Each timeline is one file at `data/timelines/<locale>/<slug>.txt`, where `<locale>` is `en` or `sr` and the filename without `.txt` becomes the URL slug:

```
Timeline title

Created: 2026-01-01
Updated: 2026-01-15
Tags: politics, war

TL;DR

<optional one-paragraph summary>

PART ONE: RECORDED HISTORY

<one or more paragraphs, one per line>

PART TWO: ALTERNATE HISTORY

<one or more paragraphs, one per line>

NOTABLE FIGURES

<optional list of names, one per line>
```

The first non-metadata line is the title. Paragraphs are one per line and are split into three-sentence blocks when rendered. A missing marker, a malformed date, or an invalid tag list fails the build rather than degrading.

### Metadata Fields

All three fields are required, must appear before the first section marker, and keep their English key names in both locales.

| Field | Format | Notes |
|---|---|---|
| `Created` | `YYYY-MM-DD` | Author-declared publication date; parsed as UTC midnight |
| `Updated` | `YYYY-MM-DD` | Must follow `Created`; an earlier value only warns |
| `Tags` | comma-separated IDs | Must follow `Updated`; 2–4 unique IDs from [`src/lib/tags.ts`](src/lib/tags.ts) |

The canonical vocabulary is 12 top-level IDs — `politics`, `war`, `diplomacy`, `technology`, `science`, `culture`, `society`, `economy`, `religion`, `space`, `sports`, `revolution` — plus 5 sport sub-categories: `motogp`, `formula-1`, `football`, `basketball`, `tennis`. A sub-category may appear only alongside `sports` and directly after it, at most two per timeline, and it counts toward the 2–4 total. Labels and URL slugs are localized centrally, so tag IDs are never translated in content files.

### Section Markers

| Section | English marker | Serbian marker |
|---|---|---|
| Summary (optional) | `TL;DR` | `TL;DR` |
| Recorded history | `PART ONE: RECORDED HISTORY` | `PRVI DEO: ZAPISANA ISTORIJA` |
| Alternate history | `PART TWO: ALTERNATE HISTORY` | `DRUGI DEO: ALTERNATIVNA ISTORIJA` |
| Notable figures (optional) | `NOTABLE FIGURES` | `ZNAČAJNE LIČNOSTI` |

### Adding a Timeline

1. Write `data/timelines/en/<slug>.txt` in the format above. Tag and people routes are derived automatically.
2. For a Serbian translation, add `data/timelines/sr/<sr-slug>.txt` with the Serbian markers, add its `"en-slug": "sr-slug"` entry to [`data/timelines/pairs.json`](data/timelines/pairs.json) (`null` for English-only), then run `npm run gen:seo` to regenerate the hreflang pair maps.
3. If the timeline introduces new notable figures, run `npm run fetch:bios` to pull their Wikipedia bios into `data/people/`, review the new JSON for wrong-subject matches, and commit it. Missing bio data degrades gracefully.
4. Run `npm run build` and confirm it completes.

[⬆ back to top](#table-of-contents)

---

## Routes

English lives at the site root and Serbian under `sr/` with localized segments. Every route is a directory containing `index.html`, and all links are relative, so the site works unchanged under the GitHub Pages project subpath.

| Page | English | Serbian |
|---|---|---|
| Home | `/` | `/sr/` |
| Timeline listing | `/timelines/` | `/sr/hronologije/` |
| Timeline article | `/timelines/<slug>/` | `/sr/hronologije/<slug>/` |
| People index | `/people/` | `/sr/osobe/` |
| Person | `/people/<slug>/` | `/sr/osobe/<slug>/` |
| Tag index | `/tags/` | `/sr/oznake/` |
| Tag | `/tags/<slug>/` | `/sr/oznake/<slug>/` |
| Sport sub-category | `/tags/sports/<slug>/` | `/sr/oznake/sport/<slug>/` |

The build also emits `404.html` as a deep-link fallback, plus `sitemap.xml`, `robots.txt`, and `.nojekyll`.

[⬆ back to top](#table-of-contents)

---

## Testing

```bash
npm test                 # run the suite once
npm run test:watch       # watch mode
npm run test:coverage    # run with v8 coverage; fails below 90% lines
```

Tests live in a top-level [`tests/`](tests) tree mirroring [`src/`](src). Coverage is measured over `src/**` and enforced at 90% lines; a run below the threshold exits non-zero.

Two additional checks guard the content pipeline:

```bash
npm run check          # run the parser against every committed timeline file
npm run gen:seo:check  # fail if the generated hreflang pair maps are stale
```

After building, validate the emitted site offline:

```bash
npm run build
npm run check:site
```

The site check validates internal links and fragments, asset paths, canonical and hreflang targets, HTML language, required Pages artifacts, and sitemap coverage under the deployment subpath. External URLs are not fetched. It also rejects stale HTML routes left in a local `dist/` after content deletions; CI runs from a fresh checkout. The 404 fallback keeps its existing home canonical, `noindex`, and sitemap exclusion.

Run the production-build browser smoke tests with Chromium:

```bash
npx playwright install chromium --only-shell
npm run build
npm run check:site
npm run test:e2e
```

Playwright starts and stops its own preview server at `http://127.0.0.1:4175/alternate-history-wiki/`; the port must be free. The tests cover English and Serbian navigation and hydration, nested tag and person pages, saved search/category/read state, theme persistence, and article/tag content with JavaScript disabled. External portrait requests are replaced with local responses, and other external requests fail the test. Console errors, uncaught exceptions and failed local HTTP responses also fail the suite. The browser suite is separate from Vitest and the line-coverage gate. Failure screenshots and traces are saved under the ignored `test-results/` directory.

The same browser gate includes axe checks tagged WCAG 2 A/AA, 2.1 A/AA, and 2.2 AA on seven representative routes in each locale, in both light and dark themes. Expanded settings and marked-read cards are checked too. Keyboard scenarios cover settings, theme/language selection, Escape with focus return, search/category filters, read toggles, and the visible-on-focus pagination fallback with automatic scrolling disabled. Run just these checks against a current build with:

```bash
npm run test:a11y
```

Accessibility reports with violations or checks needing human review are attached to the Playwright results. Automated scans and these keyboard scenarios cover selected pages and states; they do not establish full WCAG conformance or replace manual screen-reader testing.

Type-check both the build and the test tree:

```bash
npx tsc --noEmit
npx tsc --noEmit -p tsconfig.test.json
```

### Pre-commit Hook

The repository includes a Husky hook at [`.husky/pre-commit`](.husky/pre-commit) that runs `npm run fetch:bios`, `npm run gen:seo`, `npm run check`, and `npm run test:coverage` before each commit. It is installed by npm's `prepare` script when dependencies are installed. To install or refresh it explicitly, run:

```bash
npm run prepare
```

A failing check aborts the commit. Note that `fetch:bios` reaches Wikipedia, so the hook needs network access; it is idempotent and skips people whose JSON already exists. Bypass the hook for a single commit only when necessary with:

```bash
git commit --no-verify
```

[⬆ back to top](#table-of-contents)

---

## Continuous Integration

Pushes to `master`, pull requests against `master`, and manual `workflow_dispatch` runs trigger [`.github/workflows/pages.yml`](.github/workflows/pages.yml). The `build` job installs dependencies with `npm ci` on the Node.js version in [`.nvmrc`](.nvmrc), runs `npm run check` (the parser check over every committed timeline file) and `npm run gen:seo:check` (the drift guard for the generated EN↔SR pair maps), type-checks the test tree with `npx tsc --noEmit -p tsconfig.test.json`, runs `npm run test:coverage`, and runs `npm run build`, which type-checks the build tree. It then runs `npm run check:site`, installs Chromium with its system dependencies, and runs `npm run test:e2e` against the generated output. Browser failure artifacts are retained for seven days. On pushes and manual runs, the `deploy` job then publishes `dist/` to GitHub Pages; pull requests run the checks only. A failing check aborts the deploy.

Enable Pages once under **Settings → Pages → Source: GitHub Actions**. Because `vite build` runs with `emptyOutDir: false`, CI's fresh checkout is the authoritative build after content deletions or renames.

[Dependabot configuration](.github/dependabot.yml) proposes npm and GitHub Actions version updates weekly on Mondays. Vitest and `@vitest/*` packages are grouped for both version and security updates to keep the runner and coverage provider aligned. Updates go through the normal pull-request checks and maintainer review. Security update PRs also depend on the repository's GitHub security-update settings.

[⬆ back to top](#table-of-contents)

---

## Open Graph Image

The social preview is generated, not hand-drawn. Regenerate it after changing the project name or tagline:

```bash
python3 scripts/gen-og-image.py
```

The script writes the same 1200×630 card to two committed paths: [`public/og-image.png`](public/og-image.png), which Vite copies to the deployed site root and [`src/lib/seo.ts`](src/lib/seo.ts) references as the default `og:image`, and [`assets/img/og-image.png`](assets/img/og-image.png), which this README embeds. It requires Pillow and a bold DejaVu or Liberation TrueType font. It contains no randomness and no timestamps, so the same inputs produce a byte-identical PNG on every run; if no suitable font is installed it fails loudly rather than falling back to a low-resolution default. It is not part of `npm run build`.

[⬆ back to top](#table-of-contents)

---

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to propose a change.

[⬆ back to top](#table-of-contents)

---

## Code of Conduct

Everyone taking part in the project follows the [Code of Conduct](CODE_OF_CONDUCT.md).

[⬆ back to top](#table-of-contents)

---

## Security

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md), never in a public issue.

[⬆ back to top](#table-of-contents)

---

## License

The project's original software and documentation are licensed under the [MIT License](LICENSE.md). Imported Wikipedia biographies are attributed to Wikipedia contributors under CC BY-SA 4.0; portraits retain their individual terms. These imports are excluded from the MIT grant. See [third-party content and attribution](THIRD_PARTY.md) for the stored credits, modification notices, and refresh procedure.

[⬆ back to top](#table-of-contents)
