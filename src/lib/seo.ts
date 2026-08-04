/**
 * SEO + social-sharing helpers. Pure string/URL/JSON-LD builders consumed by
 * scripts/prerender.ts to bake per-page <head> metadata into static HTML.
 *
 * This module is the single source of truth for the deployed origin, the
 * localized route paths, and the EN<->SR pair maps that drive hreflang. It lives
 * under src/ so it is coverage-gated; prerender.ts (excluded from coverage) is a
 * thin orchestrator that injects the strings this module returns.
 */

import { routeSeg, dictionaries, tagDescriptionKey, type Lang } from '../i18n/strings';
import { tagIdFromSlug, tagPath, type TagId } from './tags';

/**
 * Deployed origin, trailing slash. GitHub Pages project subpath (no CNAME in
 * repo). If a custom domain is added, change this one constant (and add a
 * public/CNAME). Every absolute SEO URL is built by joining onto this.
 */
export const SITE_ORIGIN = 'https://zlatanstajic.github.io/alternate-history-wiki/';

/** og:locale value per language (distinct from intlLocale's sr-Latn). */
export const ogLocale: Record<Lang, string> = { en: 'en_US', sr: 'sr_RS' };

/** hreflang value per language. x-default always points at EN. */
const hreflangCode: Record<Lang, string> = { en: 'en', sr: 'sr-Latn' };

export type RouteKind =
  | 'home'
  | 'timelines'
  | 'timeline'
  | 'people'
  | 'person'
  | 'tags'
  | 'tag'
  | 'notfound';

export interface PageSeo {
  kind: RouteKind;
  lang: Lang;
  title: string; // full <title> text
  description: string; // meta description / og:description / twitter:description
  path: string[]; // localized path segments, e.g. ['timelines', slug]; [] for home
  altPath: string[] | null; // counterpart-locale path segments, or null if none
  altLang: Lang | null;
  image?: string; // defaults to SITE_ORIGIN + 'og-image.png'
  noindex?: boolean;
  jsonLdInput?: {
    created?: string; // ISO
    modified?: string; // ISO
    personName?: string;
    sameAs?: string; // person's Wikipedia URL (from the committed bio JSON)
  };
}

const DEFAULT_IMAGE = SITE_ORIGIN + 'og-image.png';
const IMAGE_WIDTH = '1200';
const IMAGE_HEIGHT = '630';
const IMAGE_ALT = 'Alternate History Wiki';
const SITE_NAME_EN = 'Alternate History Wiki';
const SITE_NAME_SR = 'Viki alternativne istorije';

const siteName = (lang: Lang): string => (lang === 'sr' ? SITE_NAME_SR : SITE_NAME_EN);

/**
 * Join path segments onto SITE_ORIGIN, collapsing accidental double slashes and
 * ensuring a trailing slash (all routes are directory-style index.html).
 */
export function absUrl(segments: string[]): string {
  const clean = segments
    .filter((s) => s !== '' && s != null)
    .map((s) => String(s).replace(/^\/+|\/+$/g, ''))
    .filter((s) => s !== '');
  if (clean.length === 0) return SITE_ORIGIN;
  return SITE_ORIGIN + clean.join('/') + '/';
}

/**
 * Build the localized path segments for a route. Mirrors prerender's output-dir
 * logic (SR routes are prefixed with 'sr'; segment names come from routeSeg).
 * Returns segments relative to the site root, e.g. ['sr', 'hronologije', slug].
 */
export function routePath(kind: RouteKind, lang: Lang, slug?: string | string[]): string[] {
  const prefix = lang === 'sr' ? ['sr'] : [];
  // Tag details take multiple segments (a sub-category nests under its parent);
  // the other detail routes are always a single slug.
  const rest = Array.isArray(slug) ? slug : [slug ?? ''];
  switch (kind) {
    case 'home':
    case 'notfound':
      return prefix;
    case 'timelines':
      return [...prefix, routeSeg[lang].timelines];
    case 'timeline':
      return [...prefix, routeSeg[lang].timelines, ...rest];
    case 'people':
      return [...prefix, routeSeg[lang].people];
    case 'person':
      return [...prefix, routeSeg[lang].people, ...rest];
    case 'tags':
      return [...prefix, routeSeg[lang].tags];
    case 'tag':
      return [...prefix, routeSeg[lang].tags, ...rest];
  }
}

/** Word-boundary truncation with ellipsis. */
export function truncate(text: string, max = 200): string {
  const t = text.trim().replace(/\s+/g, ' ');
  if (t.length <= max) return t;
  const slice = t.slice(0, max);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > 0 ? slice.slice(0, lastSpace) : slice;
  return cut.replace(/[.,;:!?]+$/, '') + '…';
}

/** Article og/meta description: TL;DR if present, else first paragraph block. */
export function articleDescription(t: {
  tldr: string | null;
  partOne: { blocks: string[]; text: string };
}): string {
  const source = t.tldr && t.tldr.trim() ? t.tldr : t.partOne.blocks[0] ?? t.partOne.text ?? '';
  return truncate(source);
}

/**
 * Person og/meta description: the Wikipedia bio extract when available (word-
 * boundary truncated), else the localized count template.
 */
export function personDescription(
  person: { timelines: unknown[]; bio?: { bio: string } },
  lang: Lang
): string {
  if (person.bio?.bio && person.bio.bio.trim()) return truncate(person.bio.bio);
  return dictionaries[lang].personMetaDescription.replace('{count}', String(person.timelines.length));
}

/** Tag og/meta description: localized count template in the locale's plural form. */
export function tagDescription(
  tag: { name: string; timelines: unknown[] },
  lang: Lang
): string {
  const count = tag.timelines.length;
  return dictionaries[lang][tagDescriptionKey(lang, count)]
    .replace('{count}', String(count))
    .replace('{tag}', tag.name);
}

/** HTML-attribute / text escaping for values interpolated into the head. */
function escAttr(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** XML text/attribute escaping for sitemap.xml. */
function escXml(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** JSON-LD payload per route kind. */
export function jsonLd(seo: PageSeo): Record<string, unknown> {
  const url = absUrl(seo.path);
  const image = seo.image ?? DEFAULT_IMAGE;
  const inLanguage = hreflangCode[seo.lang];
  const publisher = {
    '@type': 'Organization',
    name: siteName(seo.lang),
    url: SITE_ORIGIN,
  };

  switch (seo.kind) {
    case 'home':
      return {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: siteName(seo.lang),
        url,
        inLanguage,
      };
    case 'timelines':
    case 'people':
    case 'tags':
    case 'tag':
      return {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: seo.title,
        description: seo.description,
        url,
        inLanguage,
      };
    case 'timeline':
      return {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: seo.title,
        description: seo.description,
        url,
        image,
        inLanguage,
        ...(seo.jsonLdInput?.created ? { datePublished: seo.jsonLdInput.created } : {}),
        ...(seo.jsonLdInput?.modified ? { dateModified: seo.jsonLdInput.modified } : {}),
        author: publisher,
        publisher,
      };
    case 'person':
      // image/sameAs only when a bio explicitly provided them (seo.image is
      // unset for bio-less people, so the og-image default is NOT asserted as
      // the person's portrait).
      return {
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: seo.jsonLdInput?.personName ?? seo.title,
        url,
        description: seo.description,
        ...(seo.image ? { image: seo.image } : {}),
        ...(seo.jsonLdInput?.sameAs ? { sameAs: seo.jsonLdInput.sameAs } : {}),
      };
    case 'notfound':
      return {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: seo.title,
        url,
        inLanguage,
      };
  }
}

/**
 * Build the full <head> fragment (meta description, canonical, OG block, Twitter
 * card, hreflang alternates, JSON-LD). Returned as an indented string ready to
 * splice into the head template.
 */
export function buildHeadTags(seo: PageSeo): string {
  const canonical = absUrl(seo.path);
  const image = seo.image ?? DEFAULT_IMAGE;
  const ogType = seo.kind === 'timeline' ? 'article' : 'website';
  const tags: string[] = [];

  if (seo.noindex) {
    tags.push(`<meta name="robots" content="noindex">`);
  }

  tags.push(`<meta name="description" content="${escAttr(seo.description)}">`);
  tags.push(`<link rel="canonical" href="${escAttr(canonical)}">`);

  // Open Graph
  tags.push(`<meta property="og:type" content="${ogType}">`);
  tags.push(`<meta property="og:title" content="${escAttr(seo.title)}">`);
  tags.push(`<meta property="og:description" content="${escAttr(seo.description)}">`);
  tags.push(`<meta property="og:url" content="${escAttr(canonical)}">`);
  tags.push(`<meta property="og:image" content="${escAttr(image)}">`);
  // Width/height are only known for the shared default card (1200x630). Per-person
  // bio portraits are variable-size Wikimedia thumbnails, so asserting 1200x630
  // for them would be wrong — omit the dimensions in that case.
  if (image === DEFAULT_IMAGE) {
    tags.push(`<meta property="og:image:width" content="${IMAGE_WIDTH}">`);
    tags.push(`<meta property="og:image:height" content="${IMAGE_HEIGHT}">`);
  }
  tags.push(`<meta property="og:image:alt" content="${escAttr(IMAGE_ALT)}">`);
  tags.push(`<meta property="og:site_name" content="${escAttr(siteName(seo.lang))}">`);
  tags.push(`<meta property="og:locale" content="${ogLocale[seo.lang]}">`);
  if (seo.altLang) {
    tags.push(`<meta property="og:locale:alternate" content="${ogLocale[seo.altLang]}">`);
  }

  // Twitter card
  tags.push(`<meta name="twitter:card" content="summary_large_image">`);
  tags.push(`<meta name="twitter:title" content="${escAttr(seo.title)}">`);
  tags.push(`<meta name="twitter:description" content="${escAttr(seo.description)}">`);
  tags.push(`<meta name="twitter:image" content="${escAttr(image)}">`);

  // hreflang alternates (skipped for noindex routes like 404)
  if (!seo.noindex) {
    const selfCode = hreflangCode[seo.lang];
    tags.push(`<link rel="alternate" hreflang="${selfCode}" href="${escAttr(canonical)}">`);
    if (seo.altLang && seo.altPath) {
      const altUrl = absUrl(seo.altPath);
      tags.push(
        `<link rel="alternate" hreflang="${hreflangCode[seo.altLang]}" href="${escAttr(altUrl)}">`
      );
    }
    // x-default -> EN URL of the pair (self if this route is EN; the SR-only
    // fallback points at EN home).
    let xDefault: string;
    if (seo.lang === 'en') {
      xDefault = canonical;
    } else if (seo.altLang === 'en' && seo.altPath) {
      xDefault = absUrl(seo.altPath);
    } else {
      xDefault = SITE_ORIGIN; // SR-only route: documented EN-home fallback
    }
    tags.push(`<link rel="alternate" hreflang="x-default" href="${escAttr(xDefault)}">`);
  }

  // JSON-LD
  const ld = JSON.stringify(jsonLd(seo)).replace(/</g, '\\u003c');
  tags.push(`<script type="application/ld+json">${ld}</script>`);

  const indent = '            ';
  return tags.map((t) => indent + t).join('\n');
}

/** robots.txt body. */
export function buildRobots(): string {
  return `User-agent: *\nAllow: /\nSitemap: ${SITE_ORIGIN}sitemap.xml\n`;
}

/** sitemap.xml body from collected route records. */
export function buildSitemap(records: { url: string; lastmod?: string }[]): string {
  const urls = records
    .map((r) => {
      const loc = `    <loc>${escXml(r.url)}</loc>`;
      const lastmod = r.lastmod ? `\n    <lastmod>${escXml(r.lastmod)}</lastmod>` : '';
      return `  <url>\n${loc}${lastmod}\n  </url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/**
 * EN slug -> SR slug for timelines. Localized slugs differ entirely, so this map
 * is the only reliable hreflang pairing source. Missing entries degrade to
 * EN-only (no SR alternate). Maintain when adding a timeline.
 */
export const timelinePairs: Record<string, string> = {
  'aleksandar-obrenovic-survives-may-coup-of-1903': 'aleksandar-obrenovic-prezivljava-majski-puc-1903',
  'alternate-nuclear-destruction-of-cuban-crisis': 'alternativno-nuklearno-unitenje-kubanske-krize',
  'american-revolution-fails': 'americka-revolucija-ne-uspeva',
  'arkan-was-never-assassinated': 'arkan-nikada-nije-ubijen',
  'balkans-that-developed-without-ottoman-occupation': 'balkan-koji-se-razvio-bez-osmanske-okupacije',
  'constantine-had-lost-at-the-milvian-bridge': 'konstantin-izgubio-kod-milvijskog-mosta',
  'divergent-soviet-moon-landing-chronicle': 'divergentna-hronika-sovjetskog-sletanja-na-mesec',
  'emperor-charles-had-kept-austria-hungary-united': 'car-karlo-odrzao-austrougarsku-na-okupu',
  'franz-ferdinand-was-never-assassinated-in-sarajevo': 'franc-ferdinand-nikada-nije-ubijen-u-sarajevu',
  'ivan-stambolic-was-never-murdered': 'ivan-stambolic-nikada-nije-ubijen',
  'john-f-kennedy-had-never-been-assassinated': 'dzon-f-kenedi-nikada-nije-ubijen',
  'karadjordje-survives-assassination': 'karadjordje-prezivljava-atentat',
  'king-alexander-i-survived-marseille': 'kralj-aleksandar-je-preziveo-marsej',
  'korea-never-split-a-unified-korean-nation': 'koreja-se-nikada-nije-podelila',
  'massas-2008-title-and-hamiltons-exit-bid': 'masina-titula-2008-i-hamiltonov-pokusaj-odlaska',
  'milos-obrenovic-and-serbian-autonomy': 'milos-obrenovic-i-srpska-autonomija',
  'nikola-tesla-had-finished-the-wardenclyffe-tower': 'nikola-tesla-zavrsio-kulu-vardenklif',
  'nikola-tesla-lost-the-war-of-the-currents-to-thomas-edison': 'nikola-tesla-izgubio-rat-struja-protiv-tomasa-edisona',
  'nikola-tesla-never-emigrated-to-the-united-states': 'nikola-tesla-nikada-nije-emigrirao-u-sjedinjene-drzave',
  'nikola-tesla-was-never-allowed-a-formal-education': 'nikoli-tesli-nikada-nije-dozvoljeno-formalno-obrazovanje',
  'no-nato-bombing-of-yugoslavia': 'nema-natovog-bombardovanja-jugoslavije',
  'no-unification-to-the-kingdom-of-shs': 'bez-ujedinjenja-u-kraljevinu-shs',
  'peaceful-breakup-of-yugoslavia': 'miran-raspad-jugoslavije',
  'petrov-crisis-starts-nuclear-war': 'petrovljeva-kriza-zapocinje-nuklearni-rat',
  'slobodan-milosevic-and-the-1996-1997-serbian-protests': 'slobodan-milosevic-i-srpski-protesti-1996-1997',
  'slobodan-milosevic-never-rose-to-power': 'slobodan-milosevic-nikada-nije-dosao-na-vlast',
  'the-1848-revolutions-had-succeeded-across-europe': 'revolucije-1848-godine-uspele-sirom-evrope',
  'the-great-library-of-alexandria-had-survived': 'velika-aleksandrijska-biblioteka-je-opstala',
  'the-ottoman-conquest-of-the-balkans-fails': 'osmansko-osvajanje-balkana-propada',
  'the-ottoman-siege-of-vienna-had-succeeded': 'osmanska-opsada-beca-uspeva',
  'the-season-mark-webber-took-the-crown': 'sezona-u-kojoj-je-mark-veber-osvojio-krunu',
  'the-silver-reign-rosberg-never-abandoned': 'srebrna-vladavina-koju-rozberg-nikada-nije-napustio',
  'the-soviet-union-had-never-collapsed': 'sovjetski-savez-se-nikada-nije-raspao',
  'the-unbroken-leg-of-valentino-rossi-at-mugello': 'neslomljena-noga-valentina-rosija-na-mudzelu',
  'the-welkom-defeat-that-reshaped-motogp': 'poraz-u-velkomu-koji-je-preoblikovao-motogp',
  'tito-assassinated-after-stalin-split': 'tito-ubijen-nakon-raskola-sa-staljinom',
  'vuk-karadzic-s-language-reform-never-succeeded': 'jezicka-reforma-vuka-karadzica-nikada-nije-uspela',
  'zoran-djindjic-survives-assassination': 'zoran-djindjic-prezivljava-atentat',
};

/**
 * EN personSlug -> SR personSlug. Names that fold to identical slugs across
 * locales are listed for a fully data-driven resolvePair. Phonetically
 * transliterated names (that fold differently) are paired by identity. Genuinely
 * ambiguous duplicates (e.g. two EN spellings of one Ottoman ruler) are omitted
 * and degrade to EN-only.
 */
export const personPairs: Record<string, string> = {
  'adolf-hitler': 'adolf-hitler',
  'adrian-newey': 'ejdrijan-njui',
  'alain-prost': 'alen-prost',
  'alan-jones': 'alan-dzons',
  'aleksandar-karadjordjevic-alexander-i': 'aleksandar-karadjordjevic-aleksandar-i',
  'aleksandar-obrenovic': 'aleksandar-obrenovic',
  'aleksandar-rankovic': 'aleksandar-rankovic',
  'aleksandar-vuletic': 'aleksandar-vuletic',
  'alex-barros': 'aleks-baros',
  'alexander-the-great': 'aleksandar-veliki',
  'alexei-leonov': 'aleksej-leonov',
  'alfred-brown': 'alfred-braun',
  'alija-izetbegovic': 'alija-izetbegovic',
  'andrea-dovizioso': 'andrea-dovicioso',
  'andrija-hebrang': 'andrija-hebrang',
  'ante-markovic': 'ante-markovic',
  'ante-pavelic': 'ante-pavelic',
  'ante-trumbic': 'ante-trumbic',
  'anthony-hamilton': 'entoni-hamilton',
  'archimedes': 'arhimed',
  'aristarchus-of-samos': 'aristarh-sa-samosa',
  'aristotle': 'aristotel',
  'artur-gorgei': 'artur-gergej',
  'augustus': 'avgust',
  'aurel-popovici': 'aurel-popovici',
  'aurelian': 'aurelijan',
  'ayrton-senna': 'ajrton-sena',
  'barry-goldwater': 'bari-goldvoter',
  'bayezid-the-first': 'bajazit-prvi',
  'benito-mussolini': 'benito-musolini',
  'benjamin-franklin': 'bendzamin-frenklin',
  'boris-yeltsin': 'boris-jeljcin',
  'brendon-hartley': 'brendon-hartli',
  'callimachus': 'kalimah',
  'casey-stoner': 'kejsi-stoner',
  'charles-albert': 'karlo-albert',
  'charles-batchelor': 'carls-becelor',
  'charles-bonesteel': 'carls-bonstil',
  'charles-peck': 'carls-pek',
  'charles-v-duke-of-lorraine': 'sarl-v-vojvoda-od-lorene',
  'christian-horner': 'kristijan-horner',
  'constantine-i-constantine-the-great': 'konstantin-i-konstantin-veliki',
  'constantius': 'konstancije',
  'count-mihaly-karolyi': 'grof-mihaj-karolji',
  'curtis-lemay': 'kertis-lemej',
  'dani-pedrosa': 'dani-pedrosa',
  'daniel-ricciardo': 'danijel-rikardo',
  'dean-rusk': 'din-rask',
  'demetrius-of-phalerum': 'demetrije-iz-falerona',
  'dimitrije-cincar-markovic': 'dimitrije-cincar-markovic',
  'diocletian': 'dioklecijan',
  'djordje-karadjordjevic': 'djordje-karadjordjevic',
  'djuro-danicic': 'djuro-danicic',
  'dobrosav-gavric': 'dobrosav-gavric',
  'draga-masin': 'draga-masin',
  'dragisa-cvetkovic': 'dragisa-cvetkovic',
  'dragoljub-ojdanic': 'dragoljub-ojdanic',
  'dragutin-dimitrijevic-apis': 'dragutin-dimitrijevic-apis',
  'draza-markovic': 'draza-markovic',
  'earl-warren': 'erl-voren',
  'elihu-thomson': 'eliju-tomson',
  'eratosthenes': 'eratosten',
  'ernst-rudiger-von-starhemberg': 'ernst-ridiger-fon-staremberg',
  'euclid': 'euklid',
  'eusebius-of-caesarea': 'euzebije-iz-cezareje',
  'felipe-massa': 'felipe-masa',
  'ferdinand-i': 'ferdinand-i',
  'fernando-alonso': 'fernando-alonso',
  'fidel-castro': 'fidel-kastro',
  'filippo-preziosi': 'filipo-preciozi',
  'franjo-tudjman': 'franjo-tudjman',
  'franz-ferdinand': 'franc-ferdinand',
  'franz-joseph': 'franc-jozef',
  'franz-joseph-i': 'franc-jozef-i',
  'frederick-william-iv': 'fridrih-vilhelm-iv',
  'galerius': 'galerije',
  'galileo': 'galilej',
  'galileo-ferraris': 'galileo-feraris',
  'gavrilo-princip': 'gavrilo-princip',
  'gennady-yanayev': 'genadij-janajev',
  'george-c-boldt': 'dzordz-k-bolt',
  'george-washington': 'dzordz-vasington',
  'george-westinghouse': 'dzordz-vestinghaus',
  'georgina-djuka-mandic': 'georgina-djuka-mandic',
  'gigi-dall-igna': 'djidji-dalinja',
  'giuseppe-garibaldi': 'djuzepe-garibaldi',
  'giuseppe-mazzini': 'djuzepe-macini',
  'grover-cleveland': 'grover-klivlend',
  'guglielmo-marconi': 'guljelmo-markoni',
  'harold-p-brown': 'harold-p-braun',
  'heikki-kovalainen': 'heiki-kovalainen',
  'helmut-marko': 'helmut-marko',
  'hero-of-alexandria': 'heron-aleksandrijski',
  'herophilus': 'herofil',
  'hipparchus': 'hiparh',
  'hubert-vedrine': 'iber-vedrin',
  'hypatia': 'hipatija',
  'igor-ivanov': 'igor-ivanov',
  'ivan-crnogoric': 'ivan-crnogoric',
  'ivan-stambolic': 'ivan-stambolic',
  'j-p-morgan': 'dz-p-morgan',
  'jack-ruby': 'dzek-rubi',
  'jacqueline-kennedy': 'zaklin-kenedi',
  'james-warden': 'dzejms-vorden',
  'jenson-button': 'dzenson-baton',
  'jeremy-burgess': 'dzeremi-berdzes',
  'jernej-kopitar': 'jernej-kopitar',
  'john-connally': 'dzon-konali',
  'john-f-kennedy': 'dzon-f-kenedi',
  'john-iii-sobieski': 'jan-iii-sobjeski',
  'jorge-lorenzo': 'horhe-lorenco',
  'joseph-stalin': 'josif-staljin',
  'josip-broz-tito': 'josip-broz-tito',
  'julian': 'julijan',
  'julius-caesar': 'julije-cezar',
  'kara-mustafa-pasha': 'kara-mustafa-pasa',
  'karadjordje': 'karadjordje',
  'karadjordje-petrovic': 'karadjordje-petrovic',
  'karl-i-charles-i': 'karlo-i-carls-i',
  'keke-rosberg': 'keke-rozberg',
  'kenny-roberts-jr': 'keni-roberts-junior',
  'kim-il-sung': 'kim-il-sung',
  'kimi-raikkonen': 'kimi-rajkonen',
  'king-george-iii': 'kralj-dzordz-iii',
  'klemens-von-metternich': 'klemens-fon-meternih',
  'lactantius': 'laktancije',
  'lajos-batthyany': 'lajos-batjani',
  'lajos-kossuth': 'lajos-kosut',
  'lazar-petrovic': 'lazar-petrovic',
  'lee-harvey-oswald': 'li-harvi-osvald',
  'leonid-kravchuk': 'leonid-kravcuk',
  'leopold-i': 'leopold-i',
  'lewis-hamilton': 'luis-hamilton',
  'licinius': 'licinije',
  'louis-barthou': 'luj-bartu',
  'louis-eugene-cavaignac': 'luj-ezen-kavenjak',
  'louis-napoleon-bonaparte': 'luj-napoleon-bonaparta',
  'louis-philippe': 'luj-filip',
  'lyndon-b-johnson': 'lindon-b-dzonson',
  'lyuh-woon-hyung': 'lju-un-hjong',
  'mahmud-the-second': 'mahmud-drugi',
  'marashli-ali-pasha': 'marasli-ali-pasa',
  'mark-webber': 'mark-veber',
  'marquis-de-lafayette': 'markiz-de-lafajet',
  'martin-brundle': 'martin-brandl',
  'masao-furusawa': 'masao-furusava',
  'maurizio-arrivabene': 'mauricio-arivabene',
  'max-biaggi': 'maks-bjadji',
  'max-verstappen': 'maks-verstapen',
  'maxentius': 'maksencije',
  'maximian': 'maksimijan',
  'mehmed-ii': 'mehmed-ii',
  'mehmed-iv': 'mehmed-iv',
  'mehmed-the-second': 'mehmed-drugi',
  'michael-masi': 'majkl-mejsi',
  'michael-schumacher': 'mihael-sumaher',
  'mikhail-gorbachev': 'mihail-gorbacov',
  'milan-kucan': 'milan-kucan',
  'milorad-legija-ulemek': 'milorad-legija-ulemek',
  'milos-obilic': 'milos-obilic',
  'milos-obrenovic': 'milos-obrenovic',
  'milovan-pavlovic': 'milovan-pavlovic',
  'milutin-tesla': 'milutin-tesla',
  'murad-the-first': 'murat-prvi',
  'nicholas-i': 'nikola-i',
  'nicky-hayden': 'niki-hejden',
  'nico-rosberg': 'niko-rozberg',
  'niki-lauda': 'niki-lauda',
  'nikita-khrushchev': 'nikita-hruscov',
  'nikola-novakovic': 'nikola-novakovic',
  'nikola-tesla': 'nikola-tesla',
  'nikolai-kamanin': 'nikolaj-kamanin',
  'oleg-makarov': 'oleg-makarov',
  'oskar-potiorek': 'oskar-potjorek',
  'otto-von-bismarck': 'oto-fon-bizmark',
  'petar-karadjordjevic': 'petar-karadjordjevic',
  'peter-i-karadjordjevic': 'petar-i-karadjordjevic',
  'peter-ii': 'petar-ii',
  'pope-innocent-xi': 'papa-inocentije-xi',
  'prince-lazar-hrebeljanovic': 'knez-lazar-hrebeljanovic',
  'prince-paul-of-yugoslavia': 'knez-pavle-karadjordjevic',
  'prince-regent-alexander': 'regent-aleksandar',
  'prince-sixtus-of-bourbon-parma': 'princ-sikst-od-burbon-parme',
  'ptolemy-i-soter': 'ptolemej-i-soter',
  'ptolemy-ii-philadelphus': 'ptolemej-ii-filadelf',
  'ptolemy-iii-euergetes': 'ptolemej-iii-euerget',
  'ptolemy-viii': 'ptolemej-viii',
  'rade-markovic': 'rade-markovic',
  'richard-nixon': 'ricard-nikson',
  'robert-f-kennedy': 'robert-f-kenedi',
  'robert-kennedy': 'robert-kenedi',
  'robert-lansing': 'robert-lansing',
  'ron-dennis': 'ron-denis',
  'ronald-reagan': 'ronald-regan',
  'sebastian-vettel': 'sebastijan-fetel',
  'sergei-korolev': 'sergej-koroljov',
  'sergio-marchionne': 'serdjo-markione',
  'sete-gibernau': 'sete-zibernau',
  'slobodan-milosevic': 'slobodan-milosevic',
  'stanford-white': 'stanford-vajt',
  'stanislav-petrov': 'stanislav-petrov',
  'stanislav-shushkevich': 'stanislav-suskevic',
  'stefan-dusan': 'stefan-dusan',
  'stevan-stratimirovic': 'stevan-stratimirovic',
  'stjepan-radic': 'stjepan-radic',
  'sultan-murad-i': 'sultan-murat-i',
  'syngman-rhee': 'singman-ri',
  'theodosius-i': 'teodosije-i',
  'theophilus': 'teofil',
  'thomas-edison': 'tomas-edison',
  'thomas-jefferson': 'tomas-dzeferson',
  'timo-bernhard': 'timo-bernhard',
  'timo-glock': 'timo-glok',
  'toto-wolff': 'toto-volf',
  'valentino-rossi': 'valentino-rosi',
  'valtteri-bottas': 'valteri-botas',
  'vasili-arkhipov': 'vasilij-arhipov',
  'victor-emmanuel-ii': 'viktor-emanuel-ii',
  'vitaly-petrov': 'vitalij-petrov',
  'vladimir-chelomei': 'vladimir-celomej',
  'vladko-macek': 'vladko-macek',
  'vlado-chernozemski': 'vlado-cernozemski',
  'vojislav-kostunica': 'vojislav-kostunica',
  'vujica-vulicevic': 'vujica-vulicevic',
  'vuk-draskovic': 'vuk-draskovic',
  'vuk-karadzic': 'vuk-karadzic',
  'wayne-rainey': 'vejn-rejni',
  'wernher-von-braun': 'verner-fon-braun',
  'william-howe': 'vilijam-hau',
  'william-kemmler': 'vilijam-kemler',
  'william-stanley-jr': 'vilijam-stenli-mladji',
  'william-walker': 'vilijam-voker',
  'woodrow-wilson': 'vudro-vilson',
  'yuri-andropov': 'jurij-andropov',
  'zeljko-raznatovic-arkan': 'zeljko-raznatovic-arkan',
  'zoran-djindjic': 'zoran-djindjic',
  'zvezdan-jovanovic': 'zvezdan-jovanovic',
  'zvonko-mateovic': 'zvonko-mateovic',
};

/**
 * Resolve a route's counterpart in the other locale for hreflang. Returns the
 * counterpart's language + localized path segments, or null when no pair exists
 * (route degrades to single-locale / EN-only). Home and listing pages always
 * pair; tag pages derive their localized counterpart from the canonical tag
 * vocabulary, while articles and person pages consult the generated pair maps.
 *
 * `altUsedTagIds` (tag routes only) is the set of tag IDs actually used by the
 * counterpart locale's content. A tag page is only emitted for tags in use, so
 * without it a tag used in one locale only would advertise a 404 counterpart.
 * Omitting the set keeps the vocabulary-only behavior (callers that know both
 * locales carry the tag, e.g. unit tests).
 */
export function resolvePair(
  kind: RouteKind,
  lang: Lang,
  slug: string | undefined,
  altUsedTagIds?: ReadonlySet<TagId>
): { altLang: Lang; altPath: string[] } | null {
  const altLang: Lang = lang === 'en' ? 'sr' : 'en';

  if (kind === 'home' || kind === 'timelines' || kind === 'people' || kind === 'tags') {
    return { altLang, altPath: routePath(kind, altLang) };
  }

  if (kind === 'notfound') return null;

  if (!slug) return null;

  if (kind === 'tag') {
    const id = tagIdFromSlug(slug, lang);
    if (!id) return null;
    if (altUsedTagIds && !altUsedTagIds.has(id)) return null;
    return { altLang, altPath: routePath('tag', altLang, tagPath(id, altLang)) };
  }

  const map = kind === 'timeline' ? timelinePairs : personPairs;
  let altSlug: string | undefined;
  if (lang === 'en') {
    altSlug = map[slug];
  } else {
    // reverse lookup: SR slug -> EN slug
    const found = Object.entries(map).find(([, sr]) => sr === slug);
    altSlug = found?.[0];
  }
  if (!altSlug) return null;
  return { altLang, altPath: routePath(kind, altLang, altSlug) };
}
