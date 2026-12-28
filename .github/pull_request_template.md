## What

<!-- What changed. -->

## Why

<!-- Why it changed. -->

Fixes #

<!-- CONTRIBUTING.md asks for an issue first and a branch named issues/<number>-<slug>, for example issues/123-fix-empty-figures-guard. Reference the issue above so it closes on merge. -->

## How tested

<!-- Describe the tests you added or updated, including failure paths and edge cases, and anything you checked by hand. -->

## Checklist

Commands from step 6 of [CONTRIBUTING.md](https://github.com/zlatanstajic/alternate-history-wiki/blob/master/CONTRIBUTING.md). Tick what you ran, and say below why anything is left unticked.

- [ ] Branch is named `issues/<number>-<slug>` and the issue is linked above
- [ ] Tests added or updated for every behavioral change
- [ ] `npm run test:coverage`
- [ ] `npm run check`
- [ ] `npm run gen:seo:check`
- [ ] `npm run build`
- [ ] `npm run check:site`
- [ ] `npx tsc --noEmit`
- [ ] `npx tsc --noEmit -p tsconfig.test.json`
- [ ] `npm run test:e2e` (run after building)
- [ ] Regenerated files committed, not hand-edited, where CONTRIBUTING.md step 5 applies
