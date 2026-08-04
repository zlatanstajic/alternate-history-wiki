// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  SITE_ORIGIN,
  ogLocale,
  absUrl,
  routePath,
  truncate,
  articleDescription,
  personDescription,
  tagDescription,
  jsonLd,
  buildHeadTags,
  buildRobots,
  buildSitemap,
  timelinePairs,
  personPairs,
  resolvePair,
  type PageSeo,
} from '../../src/lib/seo';

const base = (over: Partial<PageSeo>): PageSeo => ({
  kind: 'home',
  lang: 'en',
  title: 'T',
  description: 'D',
  path: [],
  altPath: null,
  altLang: null,
  ...over,
});

describe('SITE_ORIGIN / ogLocale', () => {
  it('has a trailing slash', () => {
    expect(SITE_ORIGIN.endsWith('/')).toBe(true);
  });
  it('maps og locales', () => {
    expect(ogLocale).toEqual({ en: 'en_US', sr: 'sr_RS' });
  });
});

describe('absUrl', () => {
  it('returns origin for empty segments', () => {
    expect(absUrl([])).toBe(SITE_ORIGIN);
    expect(absUrl(['', ''])).toBe(SITE_ORIGIN);
  });
  it('joins with a single slash and trailing slash', () => {
    expect(absUrl(['timelines', 'foo'])).toBe(SITE_ORIGIN + 'timelines/foo/');
  });
  it('strips stray leading/trailing slashes on segments (no double slash)', () => {
    const url = absUrl(['/sr/', '/hronologije/', 'bar']);
    expect(url).toBe(SITE_ORIGIN + 'sr/hronologije/bar/');
    expect(url.slice(SITE_ORIGIN.length)).not.toContain('//');
  });
});

describe('routePath', () => {
  it('home/notfound are prefix only', () => {
    expect(routePath('home', 'en')).toEqual([]);
    expect(routePath('home', 'sr')).toEqual(['sr']);
    expect(routePath('notfound', 'en')).toEqual([]);
  });
  it('localizes timeline/people/tag segments per lang', () => {
    expect(routePath('timelines', 'en')).toEqual(['timelines']);
    expect(routePath('timelines', 'sr')).toEqual(['sr', 'hronologije']);
    expect(routePath('people', 'en')).toEqual(['people']);
    expect(routePath('people', 'sr')).toEqual(['sr', 'osobe']);
    expect(routePath('tags', 'en')).toEqual(['tags']);
    expect(routePath('tags', 'sr')).toEqual(['sr', 'oznake']);
  });
  it('appends slug for timeline/person/tag', () => {
    expect(routePath('timeline', 'en', 'x')).toEqual(['timelines', 'x']);
    expect(routePath('person', 'sr', 'y')).toEqual(['sr', 'osobe', 'y']);
    expect(routePath('timeline', 'en')).toEqual(['timelines', '']);
    expect(routePath('tag', 'en', 'society')).toEqual(['tags', 'society']);
    expect(routePath('tag', 'sr', 'drustvo')).toEqual(['sr', 'oznake', 'drustvo']);
  });
  it('accepts multi-segment tag paths for nested sub-categories', () => {
    expect(routePath('tag', 'en', ['sports', 'formula-1'])).toEqual([
      'tags',
      'sports',
      'formula-1',
    ]);
    expect(routePath('tag', 'sr', ['sport', 'kosarka'])).toEqual([
      'sr',
      'oznake',
      'sport',
      'kosarka',
    ]);
  });
});

describe('truncate', () => {
  it('leaves short text untouched (collapsing whitespace)', () => {
    expect(truncate('a  b\nc')).toBe('a b c');
  });
  it('truncates on a word boundary with ellipsis', () => {
    const words = Array(60).fill('word').join(' ');
    const out = truncate(words, 20);
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(21);
    expect(out).not.toContain('  ');
  });
  it('handles a single overlong token (no space to break on)', () => {
    const out = truncate('x'.repeat(50), 10);
    expect(out).toBe('x'.repeat(10) + '…');
  });
  it('trims trailing punctuation before the ellipsis', () => {
    const out = truncate('hello world, more stuff here', 13);
    expect(out).toBe('hello world…');
  });
});

describe('articleDescription', () => {
  it('prefers tldr when present', () => {
    expect(
      articleDescription({ tldr: 'The summary.', partOne: { blocks: ['B'], text: 'B' } })
    ).toBe('The summary.');
  });
  it('falls back to first block when tldr is empty/blank', () => {
    expect(
      articleDescription({ tldr: '   ', partOne: { blocks: ['First block.'], text: 'ignored' } })
    ).toBe('First block.');
    expect(
      articleDescription({ tldr: null, partOne: { blocks: ['Only block.'], text: 't' } })
    ).toBe('Only block.');
  });
  it('falls back to text when no blocks', () => {
    expect(articleDescription({ tldr: null, partOne: { blocks: [], text: 'Raw text.' } })).toBe(
      'Raw text.'
    );
  });
});

describe('personDescription', () => {
  it('interpolates the timeline count per locale', () => {
    expect(personDescription({ timelines: [1, 2, 3] }, 'en')).toContain('3');
    expect(personDescription({ timelines: [1] }, 'sr')).toContain('1');
    expect(personDescription({ timelines: [1, 2] }, 'en')).not.toContain('{count}');
  });
  it('prefers the bio text when present (truncated)', () => {
    const bioText = 'Inventor and electrical engineer. ' + 'x'.repeat(300);
    const d = personDescription({ timelines: [1], bio: { bio: bioText } }, 'en');
    // truncate() strips trailing punctuation before adding the ellipsis
    expect(d.startsWith('Inventor and electrical engineer')).toBe(true);
    expect(d.length).toBeLessThanOrEqual(201); // truncate(200) + ellipsis
  });
  it('falls back to the count template when bio is empty/whitespace', () => {
    expect(personDescription({ timelines: [1, 2], bio: { bio: '   ' } }, 'en')).toContain('2');
  });
});

describe('tagDescription', () => {
  const tag = (count: number, name = 'Space') => ({ name, timelines: Array(count).fill(0) });

  it('interpolates count and tag name, leaving no placeholders', () => {
    const d = tagDescription(tag(3), 'en');
    expect(d).toBe('Explore 3 alternate-history timelines tagged Space on this wiki.');
    expect(d).not.toContain('{');
  });

  it('picks the Serbian plural form per bucket (accusative after "Istražite")', () => {
    expect(tagDescription(tag(1, 'Svemir'), 'sr')).toBe(
      'Istražite 1 hronologiju alternativne istorije sa oznakom Svemir na ovom vikiju.'
    );
    expect(tagDescription(tag(3, 'Svemir'), 'sr')).toContain('3 hronologije');
    expect(tagDescription(tag(5, 'Svemir'), 'sr')).toContain('5 hronologija');
    expect(tagDescription(tag(13, 'Svemir'), 'sr')).toContain('13 hronologija');
  });

  it('uses the English singular at count 1', () => {
    expect(tagDescription(tag(1), 'en')).toBe(
      'Explore 1 alternate-history timeline tagged Space on this wiki.'
    );
  });
});

describe('jsonLd', () => {
  it('home -> WebSite', () => {
    const j = jsonLd(base({ kind: 'home', lang: 'sr', path: ['sr'] }));
    expect(j['@type']).toBe('WebSite');
    expect(j.inLanguage).toBe('sr-Latn');
    expect(j.url).toBe(SITE_ORIGIN + 'sr/');
  });
  it('timeline, people, and tag collections -> CollectionPage', () => {
    expect(jsonLd(base({ kind: 'timelines', path: ['timelines'] }))['@type']).toBe(
      'CollectionPage'
    );
    expect(jsonLd(base({ kind: 'people', path: ['people'] }))['@type']).toBe('CollectionPage');
    expect(jsonLd(base({ kind: 'tags', path: ['tags'] }))['@type']).toBe('CollectionPage');
    expect(jsonLd(base({ kind: 'tag', path: ['tags', 'politics'] }))['@type']).toBe(
      'CollectionPage'
    );
  });
  it('timeline -> Article with dates when provided', () => {
    const j = jsonLd(
      base({
        kind: 'timeline',
        path: ['timelines', 's'],
        jsonLdInput: { created: '2020-01-01T00:00:00.000Z', modified: '2021-01-01T00:00:00.000Z' },
      })
    );
    expect(j['@type']).toBe('Article');
    expect(j.datePublished).toBe('2020-01-01T00:00:00.000Z');
    expect(j.dateModified).toBe('2021-01-01T00:00:00.000Z');
    expect((j.publisher as Record<string, unknown>)['@type']).toBe('Organization');
  });
  it('timeline -> Article omits dates when absent', () => {
    const j = jsonLd(base({ kind: 'timeline', path: ['timelines', 's'] }));
    expect(j.datePublished).toBeUndefined();
    expect(j.dateModified).toBeUndefined();
  });
  it('person -> Person minimal (name/url/description only)', () => {
    const j = jsonLd(
      base({ kind: 'person', path: ['people', 'p'], jsonLdInput: { personName: 'Ada' } })
    );
    expect(j['@type']).toBe('Person');
    expect(j.name).toBe('Ada');
    expect(Object.keys(j).sort()).toEqual(['@context', '@type', 'description', 'name', 'url']);
  });
  it('person adds image and sameAs when a bio provides them', () => {
    const j = jsonLd(
      base({
        kind: 'person',
        path: ['people', 'p'],
        image: 'https://upload.wikimedia.org/x.jpg',
        jsonLdInput: { personName: 'Ada', sameAs: 'https://en.wikipedia.org/wiki/Ada' },
      })
    );
    expect(j.image).toBe('https://upload.wikimedia.org/x.jpg');
    expect(j.sameAs).toBe('https://en.wikipedia.org/wiki/Ada');
  });
  it('person falls back to title when no personName', () => {
    expect(jsonLd(base({ kind: 'person', title: 'Fallback', path: ['people', 'p'] })).name).toBe(
      'Fallback'
    );
  });
  it('notfound -> WebPage', () => {
    expect(jsonLd(base({ kind: 'notfound' }))['@type']).toBe('WebPage');
  });
});

describe('buildHeadTags', () => {
  it('EN paired route emits canonical, both hreflangs, and x-default to self', () => {
    const html = buildHeadTags(
      base({
        kind: 'timeline',
        lang: 'en',
        path: ['timelines', 'a'],
        altLang: 'sr',
        altPath: ['sr', 'hronologije', 'b'],
      })
    );
    expect(html).toContain(`<link rel="canonical" href="${SITE_ORIGIN}timelines/a/">`);
    expect(html).toContain(`hreflang="en" href="${SITE_ORIGIN}timelines/a/"`);
    expect(html).toContain(`hreflang="sr-Latn" href="${SITE_ORIGIN}sr/hronologije/b/"`);
    expect(html).toContain(`hreflang="x-default" href="${SITE_ORIGIN}timelines/a/"`);
    expect(html).toContain('og:locale:alternate" content="sr_RS"');
    expect(html).toContain('og:type" content="article"');
  });
  it('SR route x-default points at the EN counterpart', () => {
    const html = buildHeadTags(
      base({
        kind: 'timeline',
        lang: 'sr',
        path: ['sr', 'hronologije', 'b'],
        altLang: 'en',
        altPath: ['timelines', 'a'],
      })
    );
    expect(html).toContain(`hreflang="x-default" href="${SITE_ORIGIN}timelines/a/"`);
    expect(html).toContain('og:locale" content="sr_RS"');
  });
  it('EN-only route: self hreflang + x-default self, no sr-Latn alternate', () => {
    const html = buildHeadTags(base({ kind: 'timeline', lang: 'en', path: ['timelines', 'a'] }));
    expect(html).toContain(`hreflang="en" href="${SITE_ORIGIN}timelines/a/"`);
    expect(html).not.toContain('sr-Latn');
    expect(html).toContain(`hreflang="x-default" href="${SITE_ORIGIN}timelines/a/"`);
    expect(html).not.toContain('og:locale:alternate');
  });
  it('SR-only route: x-default falls back to EN home', () => {
    const html = buildHeadTags(base({ kind: 'person', lang: 'sr', path: ['sr', 'osobe', 'z'] }));
    expect(html).toContain(`hreflang="x-default" href="${SITE_ORIGIN}"`);
    expect(html).not.toContain('hreflang="en"');
  });
  it('noindex route omits hreflang and adds robots noindex', () => {
    const html = buildHeadTags(base({ kind: 'notfound', noindex: true }));
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).not.toContain('hreflang');
  });
  it('escapes special chars in title/description', () => {
    const html = buildHeadTags(base({ title: 'A & B <c>', description: '"q"' }));
    expect(html).toContain('content="A &amp; B &lt;c&gt;"');
    expect(html).toContain('content="&quot;q&quot;"');
  });
  it('emits JSON-LD script with escaped angle brackets', () => {
    const html = buildHeadTags(base({ kind: 'home' }));
    expect(html).toContain('<script type="application/ld+json">');
    expect(html).not.toMatch(/ld\+json">[^]*?<(?!\/script)/); // no raw < inside payload
  });
  it('uses a custom image when supplied', () => {
    const html = buildHeadTags(base({ image: 'https://x/y.png' }));
    expect(html).toContain('og:image" content="https://x/y.png"');
    expect(html).toContain('twitter:card" content="summary_large_image"');
  });
  it('asserts 1200x630 dimensions for the default shared card image', () => {
    const html = buildHeadTags(base({ kind: 'home' })); // no image -> default og-image.png
    expect(html).toContain('og:image:width" content="1200"');
    expect(html).toContain('og:image:height" content="630"');
  });
  it('omits og:image:width/height for a per-person portrait (non-default image)', () => {
    const html = buildHeadTags(
      base({ kind: 'person', lang: 'en', path: ['people', 'z'], image: 'https://upload.wikimedia.org/x/330px-Z.jpg' })
    );
    expect(html).toContain('og:image" content="https://upload.wikimedia.org/x/330px-Z.jpg"');
    expect(html).not.toContain('og:image:width');
    expect(html).not.toContain('og:image:height');
  });
});

describe('buildRobots', () => {
  it('allows all and points at the sitemap', () => {
    const r = buildRobots();
    expect(r).toContain('User-agent: *');
    expect(r).toContain('Allow: /');
    expect(r).toContain(`Sitemap: ${SITE_ORIGIN}sitemap.xml`);
  });
});

describe('buildSitemap', () => {
  it('emits one <url> per record with absolute loc', () => {
    const xml = buildSitemap([
      { url: SITE_ORIGIN, lastmod: '2020-01-01' },
      { url: SITE_ORIGIN + 'timelines/a/' },
    ]);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain(`<loc>${SITE_ORIGIN}</loc>`);
    expect(xml).toContain('<lastmod>2020-01-01</lastmod>');
    expect(xml).toContain(`<loc>${SITE_ORIGIN}timelines/a/</loc>`);
    expect((xml.match(/<url>/g) || []).length).toBe(2);
  });
  it('XML-escapes ampersands in urls', () => {
    const xml = buildSitemap([{ url: 'https://x/?a=1&b=2' }]);
    expect(xml).toContain('<loc>https://x/?a=1&amp;b=2</loc>');
  });
});

describe('pair maps', () => {
  it('timelinePairs is non-empty with distinct SR targets', () => {
    const values = Object.values(timelinePairs);
    expect(values.length).toBeGreaterThan(0);
    expect(new Set(values).size).toBe(values.length);
  });
  it('personPairs is non-empty and every value is a string', () => {
    expect(Object.keys(personPairs).length).toBeGreaterThan(90);
    expect(Object.values(personPairs).every((v) => typeof v === 'string')).toBe(true);
  });
});

describe('resolvePair', () => {
  it('home/timelines/people/tags listings always pair', () => {
    expect(resolvePair('home', 'en', undefined)).toEqual({ altLang: 'sr', altPath: ['sr'] });
    expect(resolvePair('timelines', 'en', undefined)).toEqual({
      altLang: 'sr',
      altPath: ['sr', 'hronologije'],
    });
    expect(resolvePair('people', 'sr', undefined)).toEqual({ altLang: 'en', altPath: ['people'] });
    expect(resolvePair('tags', 'en', undefined)).toEqual({
      altLang: 'sr',
      altPath: ['sr', 'oznake'],
    });
  });
  it('notfound never pairs', () => {
    expect(resolvePair('notfound', 'en', undefined)).toBeNull();
  });
  it('timeline/person with no slug returns null', () => {
    expect(resolvePair('timeline', 'en', undefined)).toBeNull();
  });
  it('EN timeline resolves to SR counterpart', () => {
    expect(resolvePair('timeline', 'en', 'american-revolution-fails')).toEqual({
      altLang: 'sr',
      altPath: ['sr', 'hronologije', 'americka-revolucija-ne-uspeva'],
    });
  });
  it('SR timeline reverse-resolves to EN counterpart', () => {
    expect(resolvePair('timeline', 'sr', 'americka-revolucija-ne-uspeva')).toEqual({
      altLang: 'en',
      altPath: ['timelines', 'american-revolution-fails'],
    });
  });
  it('person pairs resolve both directions', () => {
    expect(resolvePair('person', 'en', 'george-washington')).toEqual({
      altLang: 'sr',
      altPath: ['sr', 'osobe', 'dzordz-vasington'],
    });
    expect(resolvePair('person', 'sr', 'dzordz-vasington')).toEqual({
      altLang: 'en',
      altPath: ['people', 'george-washington'],
    });
  });
  it('tag pages pair localized slugs deterministically in both directions', () => {
    expect(resolvePair('tag', 'en', 'society')).toEqual({
      altLang: 'sr',
      altPath: ['sr', 'oznake', 'drustvo'],
    });
    expect(resolvePair('tag', 'sr', 'drustvo')).toEqual({
      altLang: 'en',
      altPath: ['tags', 'society'],
    });
    expect(resolvePair('tag', 'en', 'does-not-exist')).toBeNull();
  });
  it('pairs a sub-category tag to its nested counterpart route', () => {
    expect(resolvePair('tag', 'en', 'formula-1')).toEqual({
      altLang: 'sr',
      altPath: ['sr', 'oznake', 'sport', 'formula-1'],
    });
    expect(resolvePair('tag', 'sr', 'kosarka')).toEqual({
      altLang: 'en',
      altPath: ['tags', 'sports', 'basketball'],
    });
  });
  it('drops tag hreflang when the counterpart locale does not use the tag', () => {
    expect(resolvePair('tag', 'en', 'society', new Set(['politics'] as const))).toBeNull();
    expect(resolvePair('tag', 'en', 'society', new Set(['society'] as const))).toEqual({
      altLang: 'sr',
      altPath: ['sr', 'oznake', 'drustvo'],
    });
    // An unknown slug still short-circuits before the used-tag check.
    expect(resolvePair('tag', 'sr', 'does-not-exist', new Set(['society'] as const))).toBeNull();
  });
  it('unknown slug degrades to null (EN-only)', () => {
    expect(resolvePair('timeline', 'en', 'does-not-exist')).toBeNull();
    expect(resolvePair('person', 'sr', 'does-not-exist')).toBeNull();
  });
});
