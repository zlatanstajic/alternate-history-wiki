# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. [AGENTS.md](AGENTS.md) is canonical: change it first, then mirror the change here. Do not add a rule that lives only in this file.

## Project rules

The full rulebook — commands, the pre-commit hook's side effects, the coverage gate, the test-config isolation, date handling, browser-safe modules, the search-index split, the SSR/hydration rules, the storage blob, the tag vocabulary, Serbian parity and plurals, relative paths, and the people-bio pipeline — lives in [AGENTS.md](AGENTS.md). Read it before changing the parser, the SEO layer, `prerender.ts`, `storage.ts`, or the test configs.

## Commands

```bash
npm run dev              # Vite dev server (SPA), :5173
npm run build            # tsc → vite build → scripts/prerender.ts; offline, no network
npm run preview          # serve dist/, :4173
npm test                 # Vitest once
npm run test:coverage    # coverage; fails below 90% lines
npm run check            # parse every committed timeline file
npm run gen:seo          # regenerate the EN↔SR pair maps in src/lib/seo.ts
npm run gen:seo:check    # drift guard for those maps
npm run fetch:bios       # MANUAL, network: Wikipedia bios into data/people/
npx tsc --noEmit && npx tsc --noEmit -p tsconfig.test.json
```

## Rules, condensed

- **The pre-commit hook is not read-only.** It runs `fetch:bios` (network, writes `data/people/`) and `gen:seo` (rewrites `src/lib/seo.ts`) before `check` and `test:coverage`. Offline commits fail; the hook may leave files modified. Do not strip those steps, and do not stage the fallout.
- **`npm run build` never touches the network, git, or file stats.** Keep it that way.
- **Coverage is gated at 90% lines** in both the hook and CI (before the build). Ship the test with the code; do not lower the threshold. Do not move logic into `scripts/prerender.ts` to escape coverage — put it in `src/lib/`.
- **Do not add the `timelines-data` plugin to `vitest.config.ts`.** It reads disk at load. `virtual:timelines-data` does not resolve in tests by design; drive `initialData` / `initialIndex` props instead.
- **`require()` in the Vite config plugin is deliberate** despite `"type": "module"`. Do not convert it to a top-level `import`.
- **Dates are author-declared `Created:` / `Updated:` fields**, strict `YYYY-MM-DD`, UTC midnight, hard-fail on malformed. Never reintroduce `mtime`, `birthtime`, or `git log` as a date source — that was the bug this replaced.
- **`personSlug.ts` and `parseDate.ts` must stay free of `node:fs` / `node:path`.** Client code imports `personSlug` from `src/lib/personSlug.ts`, never from `loadTimelines.ts`. The Serbian-Latin fold runs before the NFD strip; changing the order breaks existing person URLs.
- **Search uses raw unescaped text (`{ text }`), separate from rendered `{ blocks }`.** Escaping the search corpus breaks queries containing `&` or `<`. The `Timelines` listing searches full article text; a `Tag` page searches titles only, because a tag entry has no body.
- **Hydration rules that look like bugs:** `Tag` reads `window.__TAG__` during render (not in an effect) and calls `useInfiniteScroll` before its not-found early return. Windowing starts at the same 24-item count on both server and first client render. The theme-init inline script is duplicated byte-identically in `index.html` and `scripts/prerender.ts` — edit both. `localStorage` is read only on mount or in effects, never during render; `lang` is write-through only, so Serbian flashes English on first paint by design.
- **`storage.ts` owns the whole `ahw:data` blob.** Keep the `isListKey()` guard in front of any key read from parsed JSON (prototype pollution). `ListState.tag` / `sub` are typed `string` because `load()` does not validate; consumers re-check the level. Filters are per view, and a tag's EN and SR pages share one slot on purpose.
- **The tag vocabulary is closed** (12 top-level + 5 sport sub-categories in `src/lib/tags.ts`). Use the accessors, never the private tables. `validateSubTags` enforces the authoring contract at parse time: parent on the same line, at most 2, directly after the parent, counted toward the 2–4 total. `tagPath()` is the only place that knows sub-category routes nest under the parent — never hard-code a tag URL.
- **Serbian has parity and plural tests.** `sr` must have every `en` key. Counted strings ship as three-key triples selected by `pluralForm()`; a single key fails parity. `routeFromPath` parses the last three path segments so nested tag routes survive a deployment sub-path.
- **Every link is relative** (`base: './'`); no root-absolute paths. `prerender.ts` computes asset depth per page. `emptyOutDir: false`, so a local `dist/` is stale — trust CI or the build summary.
- **People bios are committed JSON, fetched manually.** `loadPeopleBios` warns and skips a bad file instead of throwing; a missing bio degrades gracefully. Under `npm run dev` SR person pages show no bio — a known, accepted dev-only gap.
- **Attribution:** `npm run fetch:bios -- --refresh-attribution` regenerates existing credits without changing prose or `fetchedAt`. Text retains CC BY-SA 4.0 with Serbian modification notices. The loader withholds uncredited portraits from page data and JSON-LD; see `THIRD_PARTY.md` and never assign the text license to a portrait.
- **Generated artifacts** — the `seo.ts` pair maps, `data/people/*.json`, and the two `og-image.png` copies — are regenerated by their scripts, never hand-edited. See the artifact table in [AGENTS.md](AGENTS.md).

## Working here

- Read a file before editing it; grep for callers before changing a signature.
- Start from the smallest relevant test (`npx vitest run tests/lib/parse.test.ts`), then run `npm run test:coverage`.
- Type-check both trees before proposing a change.
- Never read or write `.env`; never put secrets in code, docs, or logs.
- Do not stage or commit; the user handles git.
