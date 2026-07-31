# Contributing to Alternate History Wiki

Thanks for considering a contribution! This file explains the recommended way
to propose changes so they can be reviewed and merged quickly.

## What this project is

Static web app that browses alternate-history timelines stored as plain-text
files in `data/timelines/*.txt`. Built with React + TypeScript + Vite with
static-site pre-rendering. **Zero runtime dependencies** — all content is
baked into static HTML at build time.

Before contributing, skim [`CLAUDE.md`](CLAUDE.md) — it documents the build
pipeline, content format, and architecture that matter when editing.

## Quick start

- Open (or find) an issue first — every change needs one, because branches are
  named after it.
- Fork repo, create branch named `issues/<number>-<short-slug>` (e.g.
  `issues/123-fix-empty-figures-guard`). Only `issues/`-prefixed branches are
  accepted; branches without it will be asked to be renamed before review.
- Add a new timeline: drop correctly-formatted `data/timelines/<slug>.txt` file —
  no code changes needed. To edit behavior: change React components in
  `src/pages/`, `src/components/`, `src/hooks/`, or `src/styles/style.css`.
- Run build, confirm no errors (see below).
- Open PR describing change, link related issue.

## Develop / run

```sh
npm install                      # install once
npm run dev                      # dev server, http://localhost:5173
npm run build                    # build dist/ with pre-rendered static pages
npm run preview                  # preview built site locally
```

## Testing your change

`npm run build` includes TypeScript checking and will throw on errors. Before
opening PR, verify:

- `npm run build` completes without error.
- Expected number of `dist/timelines/<slug>/index.html` files (one per
  `data/timelines/*.txt` file).
- `npm run preview` renders home page with random picks, timelines page with
  search/filters working, article pages with dates and content, mark-as-read
  persists between pages.
- No TypeScript errors: `npx tsc --noEmit`.
- No errors in browser console.

## Conventions that matter when editing

Full list in [`CLAUDE.md`](CLAUDE.md).

- **Content format** — each `data/timelines/<slug>.txt`: title line, blank,
  `PART ONE: RECORDED HISTORY`, one or more paragraph lines, `PART TWO: ALTERNATE HISTORY`, one or more paragraph lines. Optional sections: `TL;DR` and
  `NOTABLE FIGURES`. Filename minus `.txt` becomes URL slug.
- **Git dates** — Created/Updated dates derive from git history (requires
  full git history). Local shallow clones fall back to filesystem mtime with a
  warning.
- **Search index** — raw unescaped text is separate from rendered HTML. Keep
  them separate; escaping search corpus breaks queries with special chars like
  `&`.
- **Relative paths** — all links are relative. Pre-render calculates asset
  path depth per page (root=`./assets`, `/timelines/`=`../assets`,
  `/timelines/<slug>/`=`../../assets`).
- **`dist/` is gitignored, fully regenerated every build** — never hand-edit.
- **React component constraints** — components used in SSR must accept
  `initialData` / `initialIndex` props, falling back to `window.__INDEX__` on
  client. Hooks must be called from component body, not conditionally.

## Issues

- Open an issue before starting work — its number is what your branch is named
  after (`issues/<number>-<short-slug>`).
- For bugs: include repro steps, browser/OS, and console output.

## Pull Requests

- Keep PRs small and scoped to a single purpose.
- Branch must use the `issues/<number>-<short-slug>` naming (see Quick start).
- Use clear titles and detailed description. Reference the issue number in the
  body (e.g. "Fixes #123") so it closes on merge.
- Describe how you tested the change.

## Commit messages

- Concise messages describing change. Example formats:
  - `fix: correct parsing guard for empty notable figures`
  - `feat: add new timeline for <subject>`

## License and conduct

- By contributing you agree contributions will be licensed under the
  repository's MIT License (see [`LICENSE.md`](LICENSE.md)).
- Be respectful in issues and PRs.

## Contact

If you need to reach the maintainer directly, use <contact@zlatanstajic.com>.

Thanks — we appreciate your help improving the app!
