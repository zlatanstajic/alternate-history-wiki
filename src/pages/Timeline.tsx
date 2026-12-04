import React from 'react';
import { useRead } from '../hooks/useRead';
import type { TagId } from '../lib/tags';

interface TimelineData {
  slug: string;
  title: string;
  created: string;
  modified: string;
  tldr: string | null;
  figures: Array<{ name: string; desc: string }> | null;
  partOne: { text: string; blocks: string[] };
  partTwo: { text: string; blocks: string[] };
  tags?: readonly TagId[];
}

declare global {
  interface Window {
    __TIMELINE__?: TimelineData;
    __INDEX__?: Array<{
      slug: string;
      title: string;
      text: string;
      modified: number;
      tags?: readonly TagId[];
    }>;
  }
}

import { Header, Footer, BackFab, ToTopFab, Disclaimer, Tldr, Figures, TagChips } from '../components/Shell';
import { useLang } from '../i18n/LangContext';

export function Timeline({ initialData }: { initialData?: TimelineData } = {}) {
  const { t, intlLocale, lang } = useLang();
  const timeline = initialData || window.__TIMELINE__;
  const { isRead, toggleRead } = useRead(timeline?.slug || '', lang);

  if (!timeline) {
    return <div>Timeline not found</div>;
  }

  const fmtDate = (isoStr: string) => {
    try {
      return new Intl.DateTimeFormat(intlLocale, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(isoStr));
    } catch {
      return isoStr;
    }
  };

  const createdStr = fmtDate(timeline.created);
  const modifiedStr = fmtDate(timeline.modified);

  return (
    <>
      <Header depth={2} />
      <main className="timeline">
        <BackFab />
        <h1>{timeline.title}</h1>
        <p className="dates">
          {t('created')}: {createdStr} · {t('updated')}: {modifiedStr}
        </p>
        <TagChips tags={timeline.tags ?? []} rootHref="../../" />
        <Disclaimer isArticle />

        {timeline.tldr && <Tldr content={timeline.tldr} />}

        <section>
          <h2>{t('partOne')}</h2>
          {timeline.partOne.blocks.map((block, i) => (
            <p key={i}>{block}</p>
          ))}
        </section>

        <section>
          <h2>{t('partTwo')}</h2>
          {timeline.partTwo.blocks.map((block, i) => (
            <p key={i}>{block}</p>
          ))}
        </section>

        {timeline.figures && <Figures figures={timeline.figures} />}

        <button
          className={`read-toggle ${isRead ? 'is-read' : ''}`}
          aria-pressed={isRead}
          onClick={() => toggleRead(!isRead)}
        >
          {isRead ? t('markAsUnread') : t('markAsRead')}
        </button>
      </main>
      <Footer />
      <ToTopFab />
    </>
  );
}
