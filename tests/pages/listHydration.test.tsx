import { afterEach, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { LangProvider } from '../../src/i18n/LangContext';
import { Timelines } from '../../src/pages/Timelines';
import { People } from '../../src/pages/People';
import { Tags } from '../../src/pages/Tags';

const index = [{ slug: 'article', title: 'An article', text: 'Article text.', modified: 1, tags: ['politics'] as const }];
const people = [{ slug: 'person', name: 'A person' }];
const tags = [{ id: 'politics' as const, slug: 'politics', name: 'Politics', timelines: index }];

afterEach(() => {
  delete window.__INDEX__;
  delete window.__PEOPLE__;
  delete window.__TAGS__;
});

for (const lang of ['en', 'sr'] as const) {
  it(`${lang}: injected index data produces the same first render as prerender props`, () => {
    window.__INDEX__ = index;
    window.__PEOPLE__ = people;
    window.__TAGS__ = tags;
    expect(renderToString(<LangProvider lang={lang}><Timelines /></LangProvider>))
      .toBe(renderToString(<LangProvider lang={lang}><Timelines initialIndex={index} /></LangProvider>));
    expect(renderToString(<LangProvider lang={lang}><People /></LangProvider>))
      .toBe(renderToString(<LangProvider lang={lang}><People initialPeople={people} /></LangProvider>));
    expect(renderToString(<LangProvider lang={lang}><Tags /></LangProvider>))
      .toBe(renderToString(<LangProvider lang={lang}><Tags initialTags={tags} /></LangProvider>));
  });
}

it('explicit empty data overrides injected data for every index', () => {
  const empty = [
    renderToString(<LangProvider><Timelines initialIndex={[]} /></LangProvider>),
    renderToString(<LangProvider><People initialPeople={[]} /></LangProvider>),
    renderToString(<LangProvider><Tags initialTags={[]} /></LangProvider>),
  ];
  window.__INDEX__ = index;
  window.__PEOPLE__ = people;
  window.__TAGS__ = tags;
  expect([
    renderToString(<LangProvider><Timelines initialIndex={[]} /></LangProvider>),
    renderToString(<LangProvider><People initialPeople={[]} /></LangProvider>),
    renderToString(<LangProvider><Tags initialTags={[]} /></LangProvider>),
  ]).toEqual(empty);
});
