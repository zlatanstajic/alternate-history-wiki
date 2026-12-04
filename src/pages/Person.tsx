import React, { useEffect, useState } from 'react';
import { Header, Footer, BackFab, ToTopFab } from '../components/Shell';
import { useLang } from '../i18n/LangContext';
import { routeSeg } from '../i18n/strings';
import { getReadStateSync } from '../hooks/useRead';
import type { ImageAttribution } from '../lib/wikimedia';

interface PersonBioData {
  bio: string;
  wikipediaUrl: string;
  imageUrl: string | null;
  imageAlt: string | null;
  bioLicense: string;
  bioLicenseUrl: string;
  bioModified: boolean;
  imageAttribution: ImageAttribution | null;
}

interface PersonData {
  slug: string;
  name: string;
  timelines: { slug: string; title: string; desc: string }[];
  bio?: PersonBioData;
}

declare global {
  interface Window {
    __PERSON__?: PersonData;
  }
}

export function Person({ initialData }: { initialData?: PersonData } = {}) {
  const { lang, t } = useLang();
  const person = initialData || window.__PERSON__;
  const [readSlugs, setReadSlugs] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!person) return;
    const read = person.timelines
      .filter((tl) => getReadStateSync(tl.slug, lang))
      .map((tl) => tl.slug);
    setReadSlugs(new Set(read));
  }, [person, lang]);

  if (!person) {
    return <div>Person not found</div>;
  }

  const tlSeg = routeSeg[lang].timelines;

  return (
    <>
      <Header depth={2} />
      <main className="timeline">
        <BackFab />
        <h1>{person.name}</h1>
        {person.bio && (
          <section className="person-bio">
            {person.bio.imageUrl && person.bio.imageAttribution && (
              <figure className="person-bio-figure">
                <img
                  loading="lazy"
                  width={180}
                  height={240}
                  src={person.bio.imageUrl}
                  alt={person.bio.imageAlt ?? person.name}
                />
                <figcaption className="person-bio-source">
                  <a href={person.bio.imageAttribution.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {t('portraitSource')}
                  </a>{' — '}{person.bio.imageAttribution.author}.{' '}
                  <a href={person.bio.imageAttribution.licenseUrl} target="_blank" rel="noopener noreferrer">
                    {person.bio.imageAttribution.license}
                  </a>
                  {person.bio.imageAttribution.credit && <>. {person.bio.imageAttribution.credit}</>}
                  {'. '}{t('portraitChanges')}
                </figcaption>
              </figure>
            )}
            <p>{person.bio.bio}</p>
            <p className="person-bio-source">
              <a href={person.bio.wikipediaUrl} target="_blank" rel="noopener noreferrer">
                {t('bioSource')}
              </a>
              {' — '}{t('bioAuthors')}.{' '}
              <a href={person.bio.bioLicenseUrl} target="_blank" rel="noopener noreferrer">
                {person.bio.bioLicense}
              </a>
              {'. '}{t('bioExcerpt')}
              {person.bio.bioModified && <> {t('bioChanges')}</>}
            </p>
          </section>
        )}
        <h2>{t('personMentionedIn')}</h2>
        <ul className="card-list">
          {person.timelines.map((tl) => (
            <li key={tl.slug} className={readSlugs.has(tl.slug) ? 'read' : ''}>
              <span className="badge" aria-hidden="true">✓</span>
              <a href={`../../${tlSeg}/${tl.slug}/`} title={tl.title}>
                {tl.title.length > 50 ? `${tl.title.slice(0, 50).trimEnd()}…` : tl.title}
              </a>
            </li>
          ))}
        </ul>
      </main>
      <Footer />
      <ToTopFab />
    </>
  );
}
