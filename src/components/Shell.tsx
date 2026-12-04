import React from 'react';
import { useRead } from '../hooks/useRead';
import { useLang } from '../i18n/LangContext';
import { useTheme } from '../theme/ThemeContext';
import { Lang, routeSeg } from '../i18n/strings';
import { DATE_FILTERS, READ_FILTERS } from '../lib/listFilters';
import type { DateFilter, ReadFilter } from '../lib/listFilters';
import { personSlug } from '../lib/personSlug';
import { isSubTagId, tagLabel, tagPath } from '../lib/tags';
import type { TagId } from '../lib/tags';
import type { Theme } from '../lib/storage';
import { exportToFile, importFromFile } from '../lib/storage';

export function ListItemWithRead({
  slug,
  title,
  updated,
  hrefBase = '',
  tags = [],
  tagRootHref = '',
  tagFilterHref,
}: {
  slug: string;
  title: string;
  updated: Date;
  hrefBase?: string;
  tags?: readonly TagId[];
  tagRootHref?: string;
  tagFilterHref?: (id: TagId) => string;
}) {
  const { lang } = useLang();
  const readState = useRead(slug, lang);
  return (
    <ListItem
      slug={slug}
      title={title}
      updated={updated}
      hrefBase={hrefBase}
      tags={tags}
      tagRootHref={tagRootHref}
      tagFilterHref={tagFilterHref}
      isRead={readState.isRead}
      onToggleRead={(newState) => readState.toggleRead(newState)}
    />
  );
}

// depth: within-language depth. 0 = lang home, 1 = /timelines/, 2 = /timelines/<slug>/.
// Same-language nav (prefix) climbs to the language home. The language toggle
// climbs to the true site root (extra ../ for /sr/ pages) then into the target.
export function Header({ depth = 0 }: { depth?: number }) {
  const { t, lang, setLang } = useLang();
  const { theme, setTheme } = useTheme();
  const prefix = depth === 0 ? './' : '../'.repeat(depth);
  const toRoot = '../'.repeat(depth + (lang === 'sr' ? 1 : 0)) || './';
  const fileInput = React.useRef<HTMLInputElement>(null);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const popupRef = React.useRef<HTMLDivElement>(null);
  const gearRef = React.useRef<HTMLButtonElement>(null);

  const onToggle = (next: Lang) => {
    if (next === lang) return;
    setLang(next);
    window.location.href = next === 'sr' ? `${toRoot}sr/` : toRoot;
  };

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-importing the same file
    if (!file) return;
    const res = await importFromFile(file);
    if (res.ok) window.location.reload();
    else window.alert(t('importError'));
  };

  React.useEffect(() => {
    if (!settingsOpen) return;
    const handler = (e: MouseEvent) => {
      if (
        !popupRef.current?.contains(e.target as Node) &&
        !gearRef.current?.contains(e.target as Node)
      ) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setSettingsOpen(false);
      gearRef.current?.focus();
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

  return (
    <header className="site-header">
      <nav>
        <a href={prefix}>{t('navHome')}</a>
        <a href={`${prefix}${routeSeg[lang].timelines}/`}>{t('navTimelines')}</a>
        <a href={`${prefix}${routeSeg[lang].people}/`}>{t('navPeople')}</a>
        <a href={`${prefix}${routeSeg[lang].tags}/`}>{t('navTags')}</a>
        <button
          ref={gearRef}
          type="button"
          className="gear-btn"
          aria-label={t('settings')}
          aria-expanded={settingsOpen}
          aria-controls={settingsOpen ? 'site-settings' : undefined}
          onClick={() => setSettingsOpen((o) => !o)}
        >
          ⚙
        </button>
        {settingsOpen && (
          <div id="site-settings" ref={popupRef} className="settings-popup" role="group" aria-label={t('settings')}>
            <p className="settings-label">{t('langToggle')}</p>
            <div className="settings-lang" role="group" aria-label={t('langToggle')}>
              <button
                type="button"
                className={`lang-opt${lang === 'en' ? ' active' : ''}`}
                aria-pressed={lang === 'en'}
                onClick={() => onToggle('en')}
              >
                {t('langEnglish')}
              </button>
              <button
                type="button"
                className={`lang-opt${lang === 'sr' ? ' active' : ''}`}
                aria-pressed={lang === 'sr'}
                onClick={() => onToggle('sr')}
              >
                {t('langSerbian')}
              </button>
            </div>
            <p className="settings-label theme-toggle">{t('themeToggle')}</p>
            <div className="settings-lang" role="group" aria-label={t('themeToggle')}>
              {(['light', 'dark', 'auto'] as Theme[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`lang-opt${theme === opt ? ' active' : ''}`}
                  aria-pressed={theme === opt}
                  onClick={() => setTheme(opt)}
                >
                  {t(opt === 'light' ? 'themeLight' : opt === 'dark' ? 'themeDark' : 'themeAuto')}
                </button>
              ))}
            </div>
            <p className="settings-label theme-toggle">{t('data')}</p>
            <div className="settings-actions">
              <button type="button" className="settings-action-btn" onClick={() => exportToFile()}>
                {t('exportData')}
              </button>
              <button
                type="button"
                className="settings-action-btn"
                onClick={() => fileInput.current?.click()}
              >
                {t('importData')}
              </button>
            </div>
          </div>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="application/json"
          hidden
          onChange={onImport}
        />
      </nav>
    </header>
  );
}

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="site-footer">
      <p>{t('footer')}</p>
    </footer>
  );
}

export function BackFab() {
  const { t } = useLang();
  const handleClick = () => {
    if (document.referrer && history.length > 1) {
      history.back();
    }
  };

  return (
    <button
      id="to-back"
      className="to-fab"
      onClick={handleClick}
      aria-label={t('goBack')}
    >
      ←
    </button>
  );
}

export function ToTopFab() {
  const { t } = useLang();
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const handleScroll = () => setVisible(window.scrollY > 400);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleClick = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 'scrollBehavior' not supported on older iOS Safari — fall back to instant scroll.
    const canSmooth = 'scrollBehavior' in document.documentElement.style;
    const behavior: ScrollBehavior = reduce || !canSmooth ? 'auto' : 'smooth';
    // Target the viewport scroller explicitly so the smooth-scroll animation isn't
    // aborted when the button leaves layout mid-scroll (WebKit/older Chromium).
    const el = document.scrollingElement ?? document.documentElement;
    if (typeof el.scrollTo === 'function') {
      el.scrollTo({ top: 0, behavior });
    } else {
      window.scrollTo({ top: 0, behavior });
    }
  };

  return (
    <button
      id="to-top"
      className={`to-fab ${visible ? 'visible' : ''}`}
      onClick={handleClick}
      aria-label={t('backToTop')}
      aria-hidden={!visible}
      disabled={!visible}
    >
      ↑
    </button>
  );
}

export function Disclaimer({ isArticle }: { isArticle?: boolean }) {
  const { t } = useLang();
  const text = isArticle ? t('disclaimerArticle') : t('disclaimerHome');

  return (
    <p className="disclaimer">
      <span className="disclaimer-icon" aria-hidden="true">⚠️</span> {text}
    </p>
  );
}

export function Tldr({ content }: { content: string }) {
  const { t } = useLang();
  return (
    <section className="tldr">
      <h2>{t('tldr')}</h2>
      <p>{content}</p>
    </section>
  );
}

export function Figures({ figures }: { figures: Array<{ name: string; desc: string }> }) {
  const { t, lang } = useLang();
  return (
    <section className="figures">
      <h2>{t('notableFigures')}</h2>
      <ul>
        {figures.map((fig) => (
          <li key={fig.name}>
            <strong>
              <a href={`../../${routeSeg[lang].people}/${personSlug(fig.name)}/`}>{fig.name}</a>
            </strong>
            {fig.desc && ` – ${fig.desc}`}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Read-state and date filter button rows, shared by the Timelines listing and
 * each tag detail page so both render identical markup and styling. The tag
 * `<select>` is deliberately NOT part of this — a tag page is already scoped to
 * one tag, so only Timelines renders that control.
 */
export function ListFilters({
  readFilter,
  dateFilter,
  onReadFilter,
  onDateFilter,
  onReset,
  canReset,
}: {
  readFilter: ReadFilter;
  dateFilter: DateFilter;
  onReadFilter: (filter: ReadFilter) => void;
  onDateFilter: (filter: DateFilter) => void;
  onReset: () => void;
  /** False when every filter already sits at its default — button stays disabled. */
  canReset: boolean;
}) {
  const { t } = useLang();
  return (
    <>
      <div className="filters" role="group" aria-label={t('filterReadStateAria')}>
        {READ_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className="filter-btn"
            data-filter={f}
            aria-pressed={readFilter === f}
            onClick={() => onReadFilter(f)}
          >
            {f === 'all' ? t('filterAll') : f === 'unread' ? t('filterUnread') : t('filterRead')}
          </button>
        ))}
      </div>

      <div className="filters" role="group" aria-label={t('filterDateAria')}>
        {DATE_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className="date-filter-btn"
            data-date-filter={f}
            aria-pressed={dateFilter === f}
            onClick={() => onDateFilter(f)}
          >
            {f === 'all' ? t('dateAny') : f === 'week' ? t('dateWeek') : f === 'month' ? t('dateMonth') : t('dateOlder')}
          </button>
        ))}
      </div>

      {/* Always rendered (disabled when there is nothing to clear) so the row
          below the filters never shifts as filters come and go. */}
      <div className="filters filters-reset">
        <button
          type="button"
          className="reset-filters-btn"
          disabled={!canReset}
          onClick={onReset}
        >
          {t('resetFilters')}
        </button>
      </div>
    </>
  );
}

// `filterHref`, when given, wins over `rootHref`: the Timelines listing builds a
// same-page query link that carries its live filter state instead of linking out
// to the tag detail route.
export function TagChips({
  tags,
  rootHref = '',
  filterHref,
}: {
  tags: readonly TagId[];
  rootHref?: string;
  filterHref?: (id: TagId) => string;
}) {
  const { lang } = useLang();
  if (!tags.length) return null;
  return (
    <span className="tag-chips">
      {tags.map((id) => (
        <a
          key={id}
          className={isSubTagId(id) ? 'tag-chip tag-chip-sub' : 'tag-chip'}
          href={
            filterHref
              ? filterHref(id)
              // A sub-category nests under its parent: tags/sports/formula-1/.
              : `${rootHref}${routeSeg[lang].tags}/${tagPath(id, lang).join('/')}/`
          }
        >
          {tagLabel(id, lang)}
        </a>
      ))}
    </span>
  );
}

export function ListItem({
  slug,
  title,
  updated,
  isRead,
  onToggleRead,
  hrefBase = '',
  tags = [],
  tagRootHref = '',
  tagFilterHref,
}: {
  slug: string;
  title: string;
  updated: Date;
  isRead: boolean;
  onToggleRead: (newState: boolean) => void;
  hrefBase?: string;
  tags?: readonly TagId[];
  tagRootHref?: string;
  tagFilterHref?: (id: TagId) => string;
}) {
  const { t, intlLocale } = useLang();
  const fmtDate = (d: Date) =>
    new Intl.DateTimeFormat(intlLocale, { year: 'numeric', month: 'long', day: 'numeric' }).format(d);

  const toggleLabel = isRead ? t('markAsUnread') : t('markAsRead');
  const displayTitle = title.length > 50 ? `${title.slice(0, 50).trimEnd()}…` : title;

  return (
    <li className={isRead ? 'read' : ''} data-slug={slug}>
      <span className="badge" aria-hidden="true">✓</span>
      <span className="list-main">
        <a href={`${hrefBase}${slug}/`} title={title}>{displayTitle}</a>
        <span className="dates">{t('updated')}: {fmtDate(updated)}</span>
        <TagChips tags={tags} rootHref={tagRootHref} filterHref={tagFilterHref} />
      </span>
      <button
        type="button"
        className={`read-toggle ${isRead ? 'is-read' : ''}`}
        aria-label={`${toggleLabel} (${title})`}
        aria-pressed={isRead}
        onClick={() => onToggleRead(!isRead)}
      >
        {isRead ? '✕' : '✓'}
      </button>
    </li>
  );
}
