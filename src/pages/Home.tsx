import React from 'react';
import { Header, Footer, ToTopFab, Disclaimer, ListItemWithRead } from '../components/Shell';
import { useLang } from '../i18n/LangContext';
import { routeSeg } from '../i18n/strings';

interface SearchEntry {
  slug: string;
  title: string;
  text: string;
  modified: number;
}

interface PersonEntry {
  slug: string;
  name: string;
}

declare global {
  interface Window {
    __INDEX__?: SearchEntry[];
    __RANDOM__?: SearchEntry[];
    __RANDOM_PEOPLE__?: PersonEntry[];
  }
}

export function Home({
  initialIndex,
  initialPeople,
}: { initialIndex?: SearchEntry[]; initialPeople?: PersonEntry[] } = {}) {
  const { t, lang } = useLang();
  const randomPicks = initialIndex || window.__RANDOM__ || [];
  const randomPeople = initialPeople || window.__RANDOM_PEOPLE__ || [];
  const tlSeg = routeSeg[lang].timelines;
  const peopleSeg = routeSeg[lang].people;

  return (
    <>
      <Header />
      <main className="home">
        <h1>{t('homeTitle')}</h1>
        <Disclaimer />

        <h2>{t('randomTimelines')}</h2>
        <ul id="random-list" className="card-list">
          {randomPicks.map((entry) => (
            <ListItemWithRead
              key={entry.slug}
              slug={entry.slug}
              title={entry.title}
              updated={new Date(entry.modified)}
              hrefBase={`${tlSeg}/`}
            />
          ))}
        </ul>

        <h2>{t('randomPeople')}</h2>
        <ul id="random-people-list" className="card-list">
          {randomPeople.map((p) => (
            <li key={p.slug}>
              <a href={`${peopleSeg}/${p.slug}/`}>{p.name.split(' — ')[0]}</a>
            </li>
          ))}
        </ul>
      </main>
      <Footer />
      <ToTopFab />
    </>
  );
}
