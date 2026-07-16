# CLAUDE.md

This file provides guidance to Claude Code when working with code in this repository.

## What this is

React + TypeScript + Vite static-site generator (SSG). Reads alternate-history timelines stored as plain-text files in `histories/*.txt`, renders them to React components, pre-renders to static HTML at build time, and deploys to GitHub Pages. Zero runtime dependencies on external frameworks for content loading—all content is baked into static HTML during build.

## Commands

```sh
npm install                     # install deps (run once)
npm run dev                     # dev server, http://localhost:5173
npm run build                   # build dist/ and pre-render static pages
npm run preview                 # preview the built site locally
npm test                        # run the Vitest suite once
npm run test:coverage           # run with v8 coverage; 90% line gate (exits non-zero if below)
```

## Testing & coverage gates

- **Vitest + v8 coverage.** `vitest.config.ts` is standalone — React plugin only, deliberately WITHOUT the `timelines-data` plugin from `vite.config.ts` (that plugin reads `histories/` from disk at load and must stay out of test collection). `test.globals: true`, `environment: 'jsdom'`, setup file `vitest.setup.ts` (imports `@testing-library/jest-dom/vitest`), `test.include: ['tests/**/*.test.{ts,tsx}']`.
- **90% line-coverage gate.** `test.coverage.thresholds.lines: 90`. Coverage includes `src/**`, excludes `tests/**`, `scripts/**`, `**/*.selfcheck.ts`, config files, `src/main.tsx`, `*.d.ts`, and the virtual module. Current line coverage ~97%.
- **Test files** live in a top-level `tests/` tree that mirrors `src/` (e.g. `tests/lib/parse.test.ts`, `tests/pages/Home.test.tsx`), NOT next to source. Lib/date tests use `// @vitest-environment node`. Page/component tests render under `LangProvider` and drive `initialIndex`/`initialData` props (no need to mock `virtual:timelines-data`). `fileDates` mocks `node:fs`.
- **tsconfig split.** Build `tsc` (`tsconfig.json`) excludes `*.test.ts(x)` so test-only jest-dom types don't touch the production build. `tsconfig.test.json` extends it with `types: ['vitest/globals', '@testing-library/jest-dom']` for editor/test type-checking.
- **Two gates run `npm run test:coverage`:** `.husky/pre-commit` (header-less husky v9 — a failing or sub-90 run aborts the commit) and `.github/workflows/pages.yml` (runs before `npm run build`; a failing run aborts the deploy).
- `scripts/parse.check.ts` (`npm run check`) is kept — it still runs the parser against real committed files, complementing the synthetic-input Vitest cases.

## Architecture

- **`src/lib/parse.ts`** — behavior-preserving TypeScript port of the old `build.mjs` parser. Reads `.txt` files, validates markers (PART ONE, PART TWO, TL;DR, NOTABLE FIGURES), splits paragraphs into 3-sentence blocks, extracts optional sections.
- **`src/lib/fileDates.ts`** — derives Created and Updated dates for a file from filesystem stats: `birthtime` for Created, `mtime` for Updated. (Named `fileDates` since v2 — dates no longer come from git history.)
- **`src/lib/loadTimelines.ts`** — loads all `.txt` files from a given source dir (locale-aware: callers pass `histories/en`), parses each, attaches filesystem dates, sorts most-recently-updated-first, exposes typed array + search-index projection.
- **`src/i18n/strings.ts`** — flat `{ en, sr }` UI-chrome dictionaries, `Lang` (`'en' | 'sr'`) and `TKey` types, and `intlLocale` map (`en` → `'en'`, `sr` → `'sr-Latn'`). UI chrome only; article prose is not translated in v1.
- **`src/i18n/LangContext.tsx`** — `LangContext`, `LangProvider`, `useLang()` returning `{ lang, setLang, t, intlLocale }`. Writes lang via `storage.setLang()` (stored in `ahw:data` blob), SSR-seeded to `en`. English is the SSR/pre-hydration default; Serbian users see a brief English flash on first paint (accepted client-swap tradeoff).
- **`vite.config.ts`** — React plugin, virtual module `virtual:timelines-data` runs `loadTimelines(histories/en)` at build time (no committed generated files).
- **`src/pages/`** — `Home` (landing + disclaimer + 3 random timeline picks + 3 random people picks; the baked-in picks are the SSR/no-JS/scraper fallback, then a mount `useEffect` re-samples fresh picks from the full `window.__INDEX__`/`window.__PEOPLE__` lists so every reload differs — build-time picks alone would be frozen until the next build), `Timelines` (search/filter/pager), `Timeline` (article with dates, TL;DR, Part One, Part Two, Notable Figures, mark-as-read), `People` (name-only search/pager listing of every distinct person), `Person` (one person's timelines with per-figure `desc`). All chrome strings via `t()`.
- **`src/lib/personSlug.ts`** — browser-safe module holding `personSlug` and `FOLD_MAP` (no `node:fs`/`node:path`), so client code (e.g. the `Figures` component) can import the slug function without dragging Node built-ins into the browser bundle. `loadTimelines.ts` imports and re-exports `personSlug` from here, so `prerender.ts`/`tests` importing it from `loadTimelines.ts` stay valid.
- **People index** — `buildPeopleIndex(timelines)` in `src/lib/loadTimelines.ts` derives the People feature from `Timeline.figures[]` (NOTABLE FIGURES) at build time: no manual entry, no runtime load. `personSlug(name)` (defined in `src/lib/personSlug.ts`) folds Serbian latin to ASCII (`đ→dj, ž→z, š→s, č→c, ć→c` and uppercase, applied BEFORE NFD strip because `đ`/`Đ` don't decompose), producing one string used as merge key, display name, and URL slug — so `Slobodan Milošević`/`Slobodan Milosevic` merge and `Karađorđe→karadjordje`. People pages are emitted per-language, each derived from that language's own NOTABLE FIGURES (EN at root, SR under `/sr/osobe/`).
- **`src/components/Shell.tsx`** — `Header` (with EN/SR language toggle), `Footer`, `ToTopFab`, `BackFab`, `Disclaimer`, `Tldr`, `Figures`, `ListItem` shared components, all chrome strings via `t()`; styling in `src/styles/style.css`. `Figures` renders each NOTABLE FIGURES name as an anchor to that person's same-language page (`../../${routeSeg[lang].people}/${personSlug(fig.name)}/`, hardcoded depth-2 prefix per `Person.tsx` precedent); `personSlug` is imported from the browser-safe `src/lib/personSlug.ts`, never from `loadTimelines.ts`. `ListItem` (timeline cards on Home/Timelines) truncates titles longer than 50 chars with an ellipsis (full title kept in the `title=` tooltip), renders the read indicator as a left-side `✓` `.badge` (visible only on read items), and uses an icon-only read toggle (`✓` unread → mark read, `✕` read → mark unread; accessible label stays "Mark as read/unread"). `Person.tsx`'s own timeline `<li>`s mirror the same `✓` badge and 50-char truncation. The article-page read toggle in `Timeline.tsx` keeps its full-width text label (primary CTA, intentionally not an icon).
- **`src/hooks/useRead.ts`** — React hook: localStorage-backed read state (stored in `ahw:data` blob).
- **`scripts/prerender.ts`** — post-build SSG: renders all pages to static HTML via `react-dom/server` (each wrapped in `LangProvider`), writes EN at root and SR under `dist/sr/`, with localized URL segments (see below): EN `dist/timelines/…`, `dist/people/…`; SR `dist/sr/hronologije/…`, `dist/sr/osobe/…` (extensionless routes), plus `dist/404.html`, `dist/sitemap.xml`, `dist/robots.txt`, and `dist/.nojekyll` for GitHub Pages.
- **`src/lib/seo.ts`** — SEO & social-sharing core (see the "SEO & social sharing" subsection below). Pure, coverage-gated builders (`buildHeadTags`, `buildSitemap`, `buildRobots`, `jsonLd`, `routePath`, `resolvePair`, description helpers) + the `SITE_ORIGIN` constant and the EN↔SR pair maps. `prerender.ts` is a thin orchestrator that injects the strings this module returns.
- **Localized URL segments** — `routeSeg` in `src/i18n/strings.ts` is the single source of truth: `en → {timelines, people}`, `sr → {hronologije, osobe}`. `prerender.ts` uses it for output dirs; `Shell.tsx`/`Home.tsx`/`Person.tsx` build same-language links from it; `App.tsx routeFromPath` recognizes every language's segments so SR deep-links parse. Route names stay lang-agnostic internally (`timelines`/`people`); only the URL segment is localized.
- **SEO & social sharing** — the per-page `<head>` (meta description, canonical, Open Graph, Twitter card, JSON-LD, hreflang) is built in `prerender.ts` via `src/lib/seo.ts` and baked into the static HTML so social scrapers (which don't run JS) see it — never emitted by React hydration. `SITE_ORIGIN` in `seo.ts` (`https://zlatanstajic.github.io/alternate-history-wiki/`, trailing slash) is the single source of truth for absolute URLs; change it (and add `public/CNAME`) if a custom domain is introduced. Head text is per-locale (EN/SR chrome from the dictionaries; article OG title/description from PARSED content, not translated — TL;DR else first paragraph, word-boundary truncated). `og:locale` = `en_US`/`sr_RS` (an explicit `ogLocale` map, distinct from `intlLocale`'s `sr-Latn`). JSON-LD is typed per route: home→`WebSite`, listings→`CollectionPage`, article→`Article` (datePublished/dateModified = filesystem ISO dates, author/publisher = the site `Organization`), person→`Person` (name+url+description only — content is AI/fictional, no asserted biographical facts). **hreflang uses explicit committed pair maps** (`timelinePairs`, `personPairs` in `seo.ts`) because EN↔SR slugs are fully localized and differ (`karadjordje-survives-assassination` ↔ `karadjordje-prezivljava-atentat`); slug equality would NOT pair them. Each route emits self-canonical + `hreflang=self` + `x-default`→EN; paired routes also emit the reciprocal `hreflang`. Missing pair entry → degrades to EN-only (no SR alternate), not an error. `sitemap.xml`/`robots.txt` are emitted into `dist/` from the SAME route enumeration `renderLang` walks, so they can't drift. The single shared `og-image.png` (1200×630) is committed in `public/`; regenerate with `scripts/gen-og-image.py` (Pillow, run manually — NOT part of `npm run build`). `index.html` carries a lighter static SEO mirror (dev SPA shell only); the authoritative head is prerender's.
- **`.github/workflows/pages.yml`** — runs `npm ci && npm run build` on push, then deploys `dist/` via GitHub Pages.

## Gotchas

- **Content format** — each `histories/en/<slug>.txt`: title line, blank, `PART ONE: RECORDED HISTORY`, one or more paragraph lines (one per line), `PART TWO: ALTERNATE HISTORY`, one or more paragraph lines. Optional sections: `TL;DR` and `NOTABLE FIGURES`. Parser throws on missing markers or empty sections. Content lives under `histories/<locale>/`; only `en` exists in v1. English section markers stay structural delimiters and are never translated — reader-facing headings are rendered by the UI via `t()`.
- **Dates** — Created/Updated come from filesystem `birthtime`/`mtime` at build time, not git. In CI each timeline's dates reflect the checkout time (roughly the build time), so deployed Created/Updated are not the content's authoring dates.
- **Search index** — the `paraAfter` and `loadTimelines` functions keep the raw unescaped text (`{ text }`) separate from rendered blocks (`{ blocks }`). The search index uses raw text so queries with `&`, `<`, etc. match correctly (React auto-escapes rendered output).
- **Relative paths** — Vite is configured with `base: './'` (relative), so all links are relative and subpath-agnostic. Pre-render calculates asset path depth per page (root=`./assets`, `/timelines/`=`../assets`, `/timelines/<slug>/`=`../../assets`). No absolute `/`-rooted links.
- **Client-side routing** — dev (`npm run dev`) runs a Vite SPA with client-side route handling. Build (`npm run build`) pre-renders static HTML with no client-side router (fallback for no-JS). `404.html` exists as a catch-all for GitHub Pages deep-link fallback.

## Adding a new timeline

1. Create `histories/en/<slug>.txt` with the format above (title, blank, markers, content).
2. If a Serbian translation exists, create `histories/sr/<sr-slug>.txt` (localized slug + `PRVI DEO`/`DRUGI DEO`/`ZNAČAJNE LIČNOSTI` markers), and add the `en-slug → sr-slug` entry to `timelinePairs` in `src/lib/seo.ts` so hreflang pairs the two. New NOTABLE FIGURES with phonetically-transliterated names also need `personPairs` entries; a missing pair degrades to EN-only rather than erroring.
3. `npm run build` parses the file, derives filesystem dates, pre-renders to `dist/timelines/<slug>/index.html`, and adds the route to `sitemap.xml`.
4. Deploy — no code changes needed (beyond the pair-map entry in step 2).

## Testing your change

- `npm run build` completes without error → all 24 EN + 24 SR timelines parse. (Counts drift with content — trust the build's own `Pre-render complete` summary line over the numbers here.)
- `dist/` contains expected file count: EN 128 routes (24 timelines + home + listing + people-listing + 101 person pages) at root, SR 128 routes (24 timelines + home + listing + people-listing + 101 person pages) under `/sr/` with localized segments (`hronologije`, `osobe`), + 404 = 257 total routes, plus non-route artifacts `sitemap.xml`, `robots.txt`, `og-image.png`, `.nojekyll`. (Person counts track each locale's NOTABLE FIGURES; recount after content changes.)
- `npm run preview` and open http://localhost:4173 (or subpath if behind a proxy) — verify home shows random timeline picks and random people picks, listing searches/filters, article pages render with dates and content, mark-as-read persists across pages, FABs behave, dark mode toggles.
- No TypeScript errors: `npx tsc --noEmit`.
- `npm run test:coverage` exits 0 with line coverage at or above 90%.
