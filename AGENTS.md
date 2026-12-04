# Alternate History Wiki Project Rules

Guidance for any coding agent working in this repository. This file is the single source of shared project rules. [`CLAUDE.md`](CLAUDE.md) imports it and contains only Claude Code-specific guidance; change general rules here without duplicating them there.

## Overview

A React 18 / TypeScript / Vite static-site generator. Content is plain text: each `data/timelines/<locale>/<slug>.txt` file holds a title, three required metadata fields, and localized section markers. The build parses those files, derives the People and Tags sections from their metadata, and pre-renders every route to static HTML through `react-dom/server`. There is no server, no database, no `.env` file, and no runtime content fetching — the deployed site is static HTML with a hydrating React bundle over it.

Locales are `en` (site root) and `sr` (under `/sr/`, Serbian Latin). Only UI chrome is translated; article prose is authored separately per locale.

## Commands

```bash
npm install              # deps; also installs the Husky pre-commit hook via `prepare`
npm run dev              # Vite dev server (SPA with client-side routing), :5173
npm run build            # tsc → vite build → scripts/prerender.ts
npm run preview          # serve the built dist/, :4173
npm test                 # Vitest, once
npm run test:coverage    # Vitest + v8 coverage; exits non-zero below 90% lines
npm run test:e2e         # Chromium smoke tests; install browser and build first
npm run test:a11y        # production accessibility scans and keyboard scenarios only
npm run check            # run the parser against every committed timeline file
npm run check:site       # validate generated links, assets, metadata and sitemap after build
npm run gen:seo          # regenerate the EN↔SR pair maps in src/lib/seo.ts
npm run gen:seo:check    # drift guard for those maps (no writes)
npm run fetch:bios       # MANUAL, network: pull Wikipedia bios into data/people/
npm run seed:dates       # MANUAL, one-off: backfill Created/Updated from git history
npx tsc --noEmit                          # type-check the build tree
npx tsc --noEmit -p tsconfig.test.json    # type-check the test tree
python3 scripts/gen-og-image.py           # MANUAL: regenerate the Open Graph card
```

Run the smallest relevant test first, then the coverage gate:

```bash
npx vitest run tests/lib/parse.test.ts
npx vitest run -t 'sub-category'
```

Laravel Boost does not apply here — this is a Node project with no `composer.json` and no `vendor/`, so these files are hand-written.

## The pre-commit hook does more than run tests, and it needs the network

- [`.husky/pre-commit`](.husky/pre-commit) runs `npm run fetch:bios && npm run gen:seo && npm run check && npm run test:coverage`. Two of those four are not read-only: `fetch:bios` calls the Wikipedia REST API and may write new files under `data/people/`, and `gen:seo` rewrites the pair maps inside `src/lib/seo.ts`.
- So a commit can fail purely because the machine is offline, and a commit can leave `src/lib/seo.ts` or `data/people/` modified but unstaged. That is expected. Do not "fix" it by deleting the generating steps from the hook — they are what keeps the derived artifacts from going stale — and do not stage the fallout on your own initiative.
- `npm run build` itself makes **no** network calls and reads only committed files. Keep it that way: never add a fetch, a git invocation, or a filesystem-stat lookup to the build path.

## Coverage is gated at 90% lines, in two places

- `npm run test:coverage` enforces `thresholds: { lines: 90 }` over `src/**`. The same command runs in the pre-commit hook and in [`.github/workflows/pages.yml`](.github/workflows/pages.yml) *before* `npm run build`, so a sub-threshold run also aborts the deploy.
- Actual line coverage sits far above the gate (~99%). Ship the test with the code in the same change; do not lower the threshold to land a change.
- Coverage deliberately excludes `scripts/**` and `**/*.selfcheck.ts`. `scripts/prerender.ts` is an untested orchestrator by design: logic that deserves coverage belongs in `src/lib/seo.ts` or `src/lib/loadTimelines.ts`, which prerender then merely injects. Do not move decisions into `prerender.ts` to dodge the gate.

## vitest.config.ts must not gain the `timelines-data` plugin

- [`vitest.config.ts`](vitest.config.ts) is standalone — React plugin only. It deliberately omits the `timelines-data` virtual-module plugin from [`vite.config.ts`](vite.config.ts), because that plugin reads `data/timelines/` from disk at load time and must stay out of test collection.
- Consequently `virtual:timelines-data` does not resolve under Vitest. Page and component tests drive the `initialIndex` / `initialData` props instead and render under `LangProvider`. That is the supported pattern; do not "fix" a failing import by adding the plugin to the test config or by mocking the virtual module into existence.
- The tsconfig split exists for the same separation: [`tsconfig.json`](tsconfig.json) excludes `tests/` so test-only jest-dom types never reach the production `tsc` pass, and [`tsconfig.test.json`](tsconfig.test.json) adds them back for the editor and the test tree. Type-check both.

## `require()` inside the Vite config plugin is deliberate

- `package.json` sets `"type": "module"`, yet the `timelines-data` plugin's `load` hook uses `require('./src/lib/loadTimelines.ts')`. This works because Vite transpiles the config file before executing it, and it keeps the content load inside the hook rather than at config-evaluation time.
- Do not rewrite it as a top-level ESM `import`. That would pull the disk-reading loader into every consumer of the config — including tooling that only wants the plugin list.

## Dates are author-declared in the content file, never derived

- `Created:` and `Updated:` are required header fields in each `.txt`, validated by [`src/lib/parseDate.ts`](src/lib/parseDate.ts): strict `YYYY-MM-DD` only, with a real UTC round-trip so impossible dates like `2026-13-40` are rejected. Values become UTC-midnight `Date` objects, which is what keeps JSON-LD, sitemap `lastmod`, and `Intl.DateTimeFormat` (which passes `timeZone: 'UTC'`) stable.
- This replaced a filesystem/git-stat helper that produced wrong dates in CI, where a fresh checkout stamps every file with the checkout time. Do not reintroduce `birthtime`, `mtime`, or `git log` as a date source, and do not make the build tolerate a missing date — a missing or malformed field must hard-fail exactly like a missing section marker. An `Updated` earlier than `Created` only warns, on purpose.
- [`scripts/seed-dates.ts`](scripts/seed-dates.ts) backfills dates from git history. It is a manual, idempotent one-off and is not part of the build or CI.

## Browser-safe modules must not import Node built-ins

- [`src/lib/personSlug.ts`](src/lib/personSlug.ts) holds `personSlug` and its fold map, and [`src/lib/parseDate.ts`](src/lib/parseDate.ts) holds date validation, specifically so client code can import them without dragging `node:fs` / `node:path` into the browser bundle. `src/lib/loadTimelines.ts` re-exports `personSlug` for the Node-side callers (`prerender.ts`, tests).
- Client components — `Figures` in [`src/components/Shell.tsx`](src/components/Shell.tsx) is the live example — must import `personSlug` from `src/lib/personSlug.ts`, never from `loadTimelines.ts`. Adding a filesystem import to either browser-safe module, or reaching for the `loadTimelines.ts` re-export from a component, breaks the bundle.
- `personSlug` folds Serbian Latin to ASCII (`đ→dj, ž→z, š→s, č→c, ć→c`) *before* the NFD strip, because `đ`/`Đ` do not decompose. The same string is the merge key, the display name, and the URL slug, which is what makes `Slobodan Milošević` and `Slobodan Milosevic` collapse into one person. Changing the order breaks existing person URLs.

## The search index keeps raw text, the render path keeps escaped blocks

- `paraAfter` and `loadTimelines` return raw unescaped text as `{ text }` alongside rendered `{ blocks }`. The search index projects the raw text on purpose, so queries containing `&`, `<`, or `>` match the source prose; React escapes the rendered output independently.
- Do not unify the two into one escaped string. Escaping the search corpus silently breaks those queries — and nothing in the type system will catch it.
- The `Timelines` listing searches the full `entry.text` haystack. A `Tag` detail page cannot: a tag entry carries no article body, so it matches on titles only. That asymmetry is data, not an oversight.

## SSR/hydration parity rules that look like bugs

- **`Tag` reads `window.__TAG__` during render**, not in an effect, so hydration of the pre-rendered page matches the server markup instead of flashing not-found. It also calls `useInfiniteScroll` *before* its not-found early return, so hook order stays stable across both branches. Both look wrong at a glance; leave them.
- The Timelines, People, and Tags indexes seed their initial state from prerender props or the injected `window.__INDEX__`, `window.__PEOPLE__`, and `window.__TAGS__` data. Deferring that data to an effect makes the first client render empty and breaks hydration. Stored filters still restore only after mount.
- **Windowing is always on.** `visibleCount` starts at the 24-item batch on the server *and* on the first client render — identical initial counts on both sides are what keeps hydration clean. Items past the first batch are reachable without JavaScript via a `<noscript>` remainder list and via a `.visually-hidden` focusable "load more" button.
- **The theme-init inline script is duplicated byte-identically** in [`index.html`](index.html) and in the shell template inside [`scripts/prerender.ts`](scripts/prerender.ts). Both carry a comment saying so. It must run before first paint to avoid a flash, which is why it cannot be imported. Edit both copies together.
- **`localStorage` is read only on mount or in effects, never during render or in prerender.** `lang` is write-through only: it is stored for export but never read back at render time, because language stays path-derived in `LangContext`. English is the SSR default, so Serbian users get a brief English flash on first paint — an accepted tradeoff, not a bug to chase.

## The persisted blob is versioned, key-guarded, and deliberately untyped in two places

- All client state lives in one versioned `localStorage` blob under `ahw:data`: theme, read state, and per-view list filters. `src/lib/storage.ts` is the only module that touches it.
- `isListKey()` validates any key read back out of parsed JSON before it is used in an object literal, because an unchecked key such as `__proto__` would pollute the prototype. Keep that guard in front of every such read.
- `ListState.tag` and `ListState.sub` are typed `string`, not `TagId`, because `load()` merges the stored blob without validating it. Consumers re-check the vocabulary level before use (`tagParam(value, sub)` redirects a sub-category ID that arrives in `?tag=` and drops a top-level ID in `?sub=`). Do not tighten those field types without adding validation at the load boundary.
- Filters are saved **per view**: `'timelines' | 'people' | 'tags' | \`tag:<canonical-id>\``. Tag slots key off the canonical ID, so a tag's EN and SR pages intentionally share one slot. A legacy pre-per-view single-`list` blob is adopted as the `timelines` slot rather than discarded, which is why `VERSION` stays `1` — the version gate exists for read-state compatibility, and cosmetic filter state is merged leniently.

## The tag vocabulary is closed, and sub-categories have an authoring contract

- [`src/lib/tags.ts`](src/lib/tags.ts) is the single source of truth: 12 top-level IDs plus 5 sport sub-categories in one flat `TAG_IDS`, with `TAG_LABELS` / `TAG_SLUGS` / `TAG_PARENTS` module-private. Go through the accessors (`tagLabel`, `tagSlug`, `tagParent`, `tagPath`, `tagIdFromSlug`, …); never import the tables. Tag IDs are locale-independent and are never translated in content files.
- `validateSubTags` in `src/lib/parse.ts` enforces the authoring contract at parse time: a sub-category never stands alone (its parent must be on the same `Tags:` line), at most `MAX_SUB_TAGS` (2) appear, they directly follow the parent, and they are **not** exempt from the 2–4 total. Relaxing any of these produces tag pages with no reachable parent.
- `tagPath(id, locale)` is the only place that knows a sub-category route nests under its parent (`/tags/sports/formula-1/`). It feeds the chips, the index hrefs, the detail page's own link depth, prerender's output dir and asset depth, and `routePath`. Hard-coding a tag URL anywhere else will drift.
- The two filter selects on the `Timelines` listing move together as one branch of the vocabulary: choosing a sub-category force-selects its parent tag, and choosing a tag resets the sub-category. Clearing the sub-category back to `all` widens one level and keeps the parent. A hand-authored contradictory URL (`?tag=politics&sub=formula-1`) is left as written so the honest zero-result combination stays reachable.
- `tagIdsByName` groups children directly after their parent rather than sorting purely alphabetically. Use `topLevelTagIdsByName` where children must be excluded.

## Serbian is not an afterthought: parity and plurals are tested

- [`src/i18n/strings.ts`](src/i18n/strings.ts) holds flat `{ en, sr }` dictionaries, and a test asserts `sr` has every `en` key. A missing key fails the suite, not the render.
- Serbian needs three plural forms, so counted strings ship as **key triples** selected by `pluralForm(lang, count)`. There are two triples today, each with its own key-mapping helper because the grammar differs: the bare count label (`timelineCountKey`) and the tag meta description (`tagDescriptionKey`), where Serbian's imperative takes the accusative. Add a new counted string as a full triple in both dictionaries — a single key will fail parity.
- URL segments are localized centrally in `routeSeg` (`en: timelines/people/tags`, `sr: hronologije/osobe/oznake`). `App.tsx`'s `routeFromPath` parses the last **three** path segments, not two, because a nested sub-category route sits two levels below the tags segment and the site must survive a deployment sub-path.

## Every link is relative, and asset depth is computed per page

- Vite is configured with `base: './'`, so the site works unchanged under the GitHub Pages project subpath. There are no root-absolute (`/`-rooted) links anywhere; adding one breaks the deployed site while looking fine in `npm run dev`.
- `prerender.ts` computes asset depth per page: root → `./assets`, `/timelines/` → `../assets`, `/timelines/<slug>/` → `../../assets`, and a nested sub-category page like `/tags/sports/formula-1/` → `../../../assets`. A new route depth needs its offset threaded through, not guessed.
- `vite build` runs with `emptyOutDir: false`, so a local `dist/` retains files from deleted or renamed content. CI's fresh checkout is the authoritative build; do not read route counts off a stale local `dist/`.
- `npm run check:site` validates the emitted files offline after build and blocks CI artifact upload on broken links, assets, localized metadata, or sitemap drift. Stale HTML in local `dist/` fails the check. The 404 fallback deliberately has the home canonical, is `noindex`, and is excluded from the sitemap.
- `npm run dev` is a client-routed SPA; `npm run build` emits static HTML with no client router, plus a `404.html` catch-all for deep links. Behavior can legitimately differ between the two.

## People bios are committed data, fetched manually

- `npm run build` reads only committed JSON under `data/people/<lang>/<person-slug>.json` and makes no network calls. `npm run fetch:bios` is the manual, idempotent fetcher (existing files are skipped).
- `npm run fetch:bios -- --refresh-attribution` regenerates existing files' attribution without changing prose or `fetchedAt`. Biography text retains CC BY-SA 4.0; Serbian transliteration is marked as a modification. Portraits require valid creator, source, and license credits; the loader withholds uncredited images from page data and JSON-LD. See `THIRD_PARTY.md`; never assign a biography's text license to its portrait.
- `loadPeopleBios` validates defensively and **never throws**: a malformed file warns and is skipped. `slug` must equal the filename stem so a drifted file cannot silently mis-attach to the wrong person, and `wikipediaUrl` / `imageUrl` must be `https://`. A person with no bio file degrades gracefully — the page renders without the bio block and without JSON-LD `image`/`sameAs`.
- Portraits are hotlinked Wikimedia thumbnail URLs; no image binaries are committed, and a rotted URL renders as alt text. SR extracts arrive from sr.wikipedia in Cyrillic and are transliterated to Serbian Latin at fetch time via `cyrillicToLatin`, then passed through `collapseRedundantParenthetical` so an EN-fallback bio does not emit a duplicate gloss like `Lunjevica (Lunjevica)`. Review new fetches for wrong-subject matches (same-name articles) and fix them through `data/people/overrides.json`, where `null` skips a figure.
- **Known dev-only gap:** the `vite.config.ts` virtual module attaches only `data/people/en` bios, so under `npm run dev` Serbian person pages show no bio. Prerender attaches per-locale bios correctly, so the built output is right. This is an accepted dev-parity gap; do not "fix" it by making the virtual module locale-aware unless the dev experience is the actual goal.

## Conventions

- Read a file before editing it, and grep for callers before changing a signature.
- Test files live in a top-level [`tests/`](tests) tree that mirrors `src/`, never beside the source. Lib and date tests opt into Node with `// @vitest-environment node`; page and component tests render under `LangProvider`.
- Browser smoke tests live in `tests/e2e/*.spec.ts`, separately from Vitest's `*.test.ts(x)` files. `playwright.config.ts` serves built `dist/` under the project subpath on isolated port 4175, with fresh browser contexts and external requests intercepted. Run after build and `check:site`; do not point these tests at a deployed site or enable reuse of an existing server. The test-tree type check includes the Playwright configuration and browser tests.
- The browser gate includes axe accessibility scans in both themes/locales and keyboard scenarios. Keep hidden back-to-top controls disabled, reveal the keyboard-only load-more control on focus, preserve text contrast for read items, and retain settings Escape/focus-return behavior and announced selection states. Accessibility reports needing manual review are saved with Playwright artifacts; passing automation is not a conformance certification.
- Page components used by SSR accept `initialData` / `initialIndex` props and fall back to the injected `window.__*` global on the client. Hooks are called unconditionally from the component body, above any early return.
- New SEO or route logic belongs in `src/lib/seo.ts` (pure, coverage-gated), with `prerender.ts` only injecting the returned strings. `SITE_ORIGIN` is the single source of truth for absolute URLs.
- Adding a timeline needs no code change. Adding a Serbian translation needs a `data/timelines/pairs.json` entry plus `npm run gen:seo`.
- Never read or write `.env`, and never put secrets in code, docs, or logs. This project has no secrets and needs none.
- Do not run `git add` or `git commit` on your own initiative; the user handles git.

## Generated and derived artifacts

| Artifact | Produced by | Committed | Kept in sync by |
|---|---|---|---|
| `timelinePairs` / `personPairs` in [`src/lib/seo.ts`](src/lib/seo.ts) | `npm run gen:seo` from `data/timelines/pairs.json` + the paired files' figure lists | Yes | `npm run gen:seo:check`, a Vitest drift test, and the pre-commit hook |
| `data/people/<lang>/*.json` | `npm run fetch:bios` (Wikipedia REST, manual) | Yes | Idempotent re-run; `data/people/overrides.json` for titles and skips |
| `public/og-image.png` and `assets/img/og-image.png` | `python3 scripts/gen-og-image.py` (Pillow, deterministic, byte-identical reruns) | Yes | Manual re-run; never hand-edit the PNGs |
| `Created:` / `Updated:` fields in timeline files | `npm run seed:dates` (one-off backfill from git history) | Yes | Idempotent; authored by hand from then on |
| People index, Tags index, tag detail routes, `sitemap.xml`, `robots.txt`, `404.html`, `.nojekyll` | `npm run build` → `scripts/prerender.ts` | No (`dist/` is git-ignored) | Regenerated every build; never hand-edit |
| `.husky/_/` | npm's `prepare` script (`husky`) | No | `npm run prepare` |

Neither pair map nor any derived index is ever hand-edited. If one looks wrong, fix the input and rerun its generator.
