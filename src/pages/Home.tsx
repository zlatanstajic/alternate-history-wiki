import React, { useEffect, useState } from 'react';
import { Header, Footer, ToTopFab, Disclaimer, ListItemWithRead } from '../components/Shell';
import { useLang } from '../i18n/LangContext';
import { routeSeg } from '../i18n/strings';
import type { TagId } from '../lib/tags';

/** Fisher–Yates shuffle over a copy; returns the first `n`. */
function sample<T>(pool: readonly T[], n: number): T[] {
  const a = [...pool];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

interface SearchEntry {
  slug: string;
  title: string;
  text: string;
  modified: number;
  tags?: readonly TagId[];
}

interface PersonEntry {
  slug: string;
  name: string;
}

declare global {
  interface Window {
    __INDEX__?: SearchEntry[];
    __PEOPLE__?: PersonEntry[];
    __RANDOM__?: SearchEntry[];
    __RANDOM_PEOPLE__?: PersonEntry[];
  }
}

export function Home({
  initialIndex,
  initialPeople,
}: { initialIndex?: SearchEntry[]; initialPeople?: PersonEntry[] } = {}) {
  const { t, lang } = useLang();
  const [randomPicks, setRandomPicks] = useState<SearchEntry[]>(
    initialIndex || (typeof window !== 'undefined' && window.__RANDOM__) || []
  );
  const [randomPeople, setRandomPeople] = useState<PersonEntry[]>(
    initialPeople || (typeof window !== 'undefined' && window.__RANDOM_PEOPLE__) || []
  );
  useEffect(() => {
    const pool = window.__INDEX__;
    if (pool && pool.length) setRandomPicks(sample(pool, 3));
    const people = window.__PEOPLE__;
    if (people && people.length) setRandomPeople(sample(people, 3));
  }, []);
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
              tags={entry.tags}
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
