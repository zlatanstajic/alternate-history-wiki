import React, { createContext, useContext, useState } from 'react';
import { dictionaries, intlLocale, Lang, TKey } from './strings';
import * as storage from '../lib/storage';

interface LangValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: TKey) => string;
  intlLocale: string;
}

const LangContext = createContext<LangValue>({
  lang: 'en',
  setLang: () => {},
  t: (key) => dictionaries.en[key],
  intlLocale: intlLocale.en,
});

// Route prefix is the source of truth for content language: /sr/* is Serbian.
function langFromPath(pathname: string): Lang {
  return /(^|\/)sr(\/|$)/.test(pathname) ? 'sr' : 'en';
}

export function LangProvider({
  children,
  lang: forcedLang,
}: {
  children: React.ReactNode;
  lang?: Lang;
}) {
  // SSR passes lang explicitly (prerender knows the route). Client derives from
  // pathname so /sr/ pages hydrate as Serbian and don't flash English.
  const [lang] = useState<Lang>(
    () =>
      forcedLang ?? (typeof window === 'undefined' ? 'en' : langFromPath(window.location.pathname))
  );

  // Record the toggle choice; navigation to the language's home is done by the
  // caller (Header) which knows the relative depth back to site root.
  // Write-through only: lang is stored in the blob for export/inspection but
  // never read back at render (language stays path-derived), preserving SSR parity.
  const setLang = (l: Lang) => {
    storage.setLang(l);
  };

  const t = (key: TKey) => dictionaries[lang][key];

  return (
    <LangContext.Provider value={{ lang, setLang, t, intlLocale: intlLocale[lang] }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
