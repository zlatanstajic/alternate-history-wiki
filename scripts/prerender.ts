/**
 * Pre-render: render React app to static HTML using react-dom/server.
 * English lives at root: dist/index.html, dist/timelines/index.html,
 * dist/timelines/<slug>/index.html. Serbian mirrors under dist/sr/* (asset
 * depth bumped +1). Plus: dist/404.html and dist/.nojekyll fallbacks.
 */

import { loadTimelines, buildPeopleIndex } from '../src/lib/loadTimelines';
import { LangProvider } from '../src/i18n/LangContext';
import { ThemeProvider } from '../src/theme/ThemeContext';
import { routeSeg, type Lang } from '../src/i18n/strings';
import { renderToString } from 'react-dom/server';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import React from 'react';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST_DIR = join(ROOT, 'dist');

console.log('✓ Loading timelines for pre-render...');
const en = loadTimelines(join(ROOT, 'histories', 'en'), 'en');
const sr = loadTimelines(join(ROOT, 'histories', 'sr'), 'sr');

// Import components dynamically
const { Home } = await import('../src/pages/Home');
const { Timelines } = await import('../src/pages/Timelines');
const { Timeline } = await import('../src/pages/Timeline');
const { People } = await import('../src/pages/People');
const { Person } = await import('../src/pages/Person');

const esc = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

/**
 * Wrap a component in HTML shell with injected data.
 * assetDepth: segments below the site root (0 = root, +1 per path segment).
 * lang: seeds LangProvider so SSR markup matches the client's pathname-derived
 * initial state — /sr/ pages render Serbian and don't flash English.
 */
function renderPage(
  component: React.ReactElement,
  title: string,
  dataScript: string | undefined,
  assetDepth: number,
  lang: Lang
): string {
  const markup = renderToString(
    React.createElement(ThemeProvider, null, React.createElement(LangProvider, { lang }, component))
  );
  const dataScriptTag = dataScript ? `<script>${dataScript}</script>` : '';
  const assetPath = assetDepth === 0 ? './assets' : '../'.repeat(assetDepth) + 'assets';
  const rootPath = assetDepth === 0 ? './' : '../'.repeat(assetDepth);
  const htmlLang = lang === 'sr' ? 'sr-Latn' : 'en';

  return `<!doctype html>
    <html lang="${htmlLang}">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <meta name="mobile-web-app-capable" content="yes">
            <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
            <meta name="apple-mobile-web-app-title" content="Alternate History Wiki">
            <link rel="apple-touch-icon" href="${rootPath}touch-icon.png">
            <link rel="icon" type="image/svg+xml" href="${rootPath}icon.svg">
            <meta name="theme-color" content="#0f172a">
            <!-- Keep byte-identical with the copy in index.html (they can drift) -->
            <script>try{var t=JSON.parse(localStorage.getItem('ahw:data')).theme;if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
            <link rel="stylesheet" href="${assetPath}/index.css">
        </head>
        <body>
            <div id="root">${markup}</div>
            ${dataScriptTag}
            <script type="module" src="${assetPath}/index.js"></script>
        </body>
    </html>
    `;
}

function writePage(path: string, content: string) {
  const dir = path.substring(0, path.lastIndexOf('/'));
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  writeFileSync(path, content);
  console.log(`  ✓ ${path}`);
}

/**
 * Render home + listing + every article + the People section for one language.
 * Path segments are localized via routeSeg (EN timelines/people, SR
 * hronologije/osobe). People are derived from this language's NOTABLE FIGURES.
 * baseDir: dist root for this language (dist for en, dist/sr for sr).
 * depthOffset: extra asset depth added because the language sits under a prefix
 * (0 for en at root, 1 for sr under /sr/). Returns the people count.
 */
function renderLang(
  lang: Lang,
  { timelines, index }: { timelines: typeof en.timelines; index: typeof en.index },
  baseDir: string,
  depthOffset: number
): number {
  const indexScript = `window.__INDEX__=${esc(index)};`;
  const tlSeg = routeSeg[lang].timelines;
  const peopleSeg = routeSeg[lang].people;

  // People index — derived from this language's NOTABLE FIGURES. Built up front
  // so Home can bake in random people too.
  const people = buildPeopleIndex(timelines);
  const peopleList = people.map((p) => ({ slug: p.slug, name: p.name }));

  // Home — random picks baked in. Copy before shuffling: .sort mutates.
  const randomPicks = [...index].sort(() => Math.random() - 0.5).slice(0, 3);
  const randomPeople = [...peopleList].sort(() => Math.random() - 0.5).slice(0, 3);
  const randomScript = `window.__RANDOM__=${esc(randomPicks)};window.__RANDOM_PEOPLE__=${esc(randomPeople)};`;
  writePage(
    join(baseDir, 'index.html'),
    renderPage(
      React.createElement(Home, { initialIndex: randomPicks, initialPeople: randomPeople }),
      'Alternate History Wiki',
      indexScript + randomScript,
      depthOffset,
      lang
    )
  );

  // Listing
  writePage(
    join(baseDir, tlSeg, 'index.html'),
    renderPage(
      React.createElement(Timelines, { initialIndex: index }),
      'All Timelines',
      indexScript,
      depthOffset + 1,
      lang
    )
  );

  // Articles
  for (const timeline of timelines) {
    const timelineData = {
      slug: timeline.slug,
      title: timeline.title,
      created: timeline.created.toISOString(),
      modified: timeline.modified.toISOString(),
      tldr: timeline.tldr,
      figures: timeline.figures,
      partOne: timeline.partOne,
      partTwo: timeline.partTwo,
    };
    const dataScript = `window.__TIMELINE__=${esc(timelineData)};${indexScript}`;
    writePage(
      join(baseDir, tlSeg, timeline.slug, 'index.html'),
      renderPage(
        React.createElement(Timeline, { initialData: timelineData }),
        `${timeline.title} – Alternate History Wiki`,
        dataScript,
        depthOffset + 2,
        lang
      )
    );
  }

  // People — derived from THIS language's NOTABLE FIGURES, emitted in-language.
  const peopleListScript = `window.__PEOPLE__=${esc(peopleList)};`;
  writePage(
    join(baseDir, peopleSeg, 'index.html'),
    renderPage(
      React.createElement(People, { initialPeople: peopleList }),
      'All People',
      peopleListScript,
      depthOffset + 1,
      lang
    )
  );
  for (const p of people) {
    const personDataScript = `window.__PERSON__=${esc(p)};`;
    writePage(
      join(baseDir, peopleSeg, p.slug, 'index.html'),
      renderPage(
        React.createElement(Person, { initialData: p }),
        p.name,
        personDataScript,
        depthOffset + 2,
        lang
      )
    );
  }

  return people.length;
}

console.log('✓ Rendering pages...');
const enPeople = renderLang('en', en, DIST_DIR, 0);
const srPeople = renderLang('sr', sr, join(DIST_DIR, 'sr'), 1);

// 404 fallback (root level, English)
writePage(
  join(DIST_DIR, '404.html'),
  renderPage(
    React.createElement(() => React.createElement('div', null, '404 – Page not found')),
    '404 Not Found',
    `window.__INDEX__=${esc(en.index)};`,
    0,
    'en'
  )
);

// .nojekyll
writeFileSync(join(DIST_DIR, '.nojekyll'), '');
console.log(`  ✓ ${join(DIST_DIR, '.nojekyll')}`);

// Per lang: home + listing + articles + people-listing + per-person pages.
const enRoutes = en.timelines.length + 2 + enPeople + 1;
const srRoutes = sr.timelines.length + 2 + srPeople + 1;
console.log(`\n✓ Pre-render complete: EN ${enRoutes} routes (${enPeople} people) + SR ${srRoutes} routes (${srPeople} people) + 404`);
console.log(`✓ Total routes: ${enRoutes + srRoutes + 1} (extensionless)`);
