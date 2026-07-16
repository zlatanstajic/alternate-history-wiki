import React from 'react';
import { useRead } from '../hooks/useRead';
import { useLang } from '../i18n/LangContext';
import { useTheme } from '../theme/ThemeContext';
import { Lang, routeSeg } from '../i18n/strings';
import { personSlug } from '../lib/personSlug';
import type { Theme } from '../lib/storage';
import { exportToFile, importFromFile } from '../lib/storage';

export function ListItemWithRead({
  slug,
  title,
  updated,
  hrefBase = '',
}: {
  slug: string;
  title: string;
  updated: Date;
  hrefBase?: string;
}) {
  const { lang } = useLang();
  const readState = useRead(slug, lang);
  return (
    <ListItem
      slug={slug}
      title={title}
      updated={updated}
      hrefBase={hrefBase}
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
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [settingsOpen]);

  return (
    <header className="site-header">
      <nav>
        <a href={prefix}>{t('navHome')}</a>
        <a href={`${prefix}${routeSeg[lang].timelines}/`}>{t('navTimelines')}</a>
        <a href={`${prefix}${routeSeg[lang].people}/`}>{t('navPeople')}</a>
        <button
          ref={gearRef}
          type="button"
          className="gear-btn"
          aria-label={t('settings')}
          aria-expanded={settingsOpen}
          onClick={() => setSettingsOpen((o) => !o)}
        >
          ⚙
        </button>
        {settingsOpen && (
          <div ref={popupRef} className="settings-popup">
            <p className="settings-label">{t('langToggle')}</p>
            <div className="settings-lang">
              <button
                type="button"
                className={`lang-opt${lang === 'en' ? ' active' : ''}`}
                onClick={() => onToggle('en')}
              >
                {t('langEnglish')}
              </button>
              <button
                type="button"
                className={`lang-opt${lang === 'sr' ? ' active' : ''}`}
                onClick={() => onToggle('sr')}
              >
                {t('langSerbian')}
              </button>
            </div>
            <p className="settings-label theme-toggle">{t('themeToggle')}</p>
            <div className="settings-lang">
              {(['light', 'dark', 'auto'] as Theme[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`lang-opt${theme === opt ? ' active' : ''}`}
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

export function ListItem({
  slug,
  title,
  updated,
  isRead,
  onToggleRead,
  hrefBase = '',
}: {
  slug: string;
  title: string;
  updated: Date;
  isRead: boolean;
  onToggleRead: (newState: boolean) => void;
  hrefBase?: string;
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
      </span>
      <button
        type="button"
        className={`read-toggle ${isRead ? 'is-read' : ''}`}
        aria-label={`${toggleLabel} (${title})`}
        onClick={() => onToggleRead(!isRead)}
      >
        {isRead ? '✕' : '✓'}
      </button>
    </li>
  );
}
