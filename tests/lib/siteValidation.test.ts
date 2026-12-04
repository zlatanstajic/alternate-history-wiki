// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { validateSite } from '../../src/lib/siteValidation';

const origin = 'https://example.com/project/';
function page(path: string, body = '', head = ''): string {
  const sr = path.startsWith('sr/');
  const canonical = path === '404.html' ? origin : origin + path.replace(/index\.html$/, '');
  return `<!doctype html><html lang="${sr ? 'sr-Latn' : 'en'}"><head><title>Page</title>
    <link rel="canonical" href="${canonical}">${path === '404.html' ? '<meta name="robots" content="noindex">' : ''}
    ${head}</head><body>${body}</body></html>`;
}

function fixture() {
  const pages = new Map([
    ['index.html', page('index.html', '<a href="sr/#section">Serbian</a><a href="?tag=sports">Filter</a>')],
    ['sr/index.html', page('sr/index.html', '<h1 id="section">Srpski</h1><script src="../assets/index.js"></script>')],
    ['tags/sports/formula-1/index.html', page('tags/sports/formula-1/index.html', '<a href="../../../">Home</a><img src="../../../icon.svg">')],
    ['404.html', page('404.html')],
  ]);
  const files = new Set([...pages.keys(), 'assets/index.js', 'icon.svg', 'sitemap.xml', 'robots.txt', '.nojekyll']);
  const sitemap = '<urlset>' + [...pages.keys()].filter((file) => file !== '404.html')
    .map((file) => `<url><loc>${origin + file.replace(/index\.html$/, '')}</loc></url>`).join('') + '</urlset>';
  return { pages, files, sitemap };
}

describe('generated-site validation', () => {
  it('accepts localized routes at a deployment subpath and the existing noindex fallback', () => {
    const { pages, files, sitemap } = fixture();
    expect(validateSite(pages, files, sitemap, origin)).toEqual([]);
  });

  it('checks stylesheet, icon, portrait, social image and script targets without fetching external links', () => {
    const { pages, files, sitemap } = fixture();
    pages.set('index.html', page('index.html', `
      <a name="legacy"></a><a href="#legacy">Anchor</a><a href="mailto:contact@example.com">Email</a>
      <a href="https://elsewhere.example/missing">External</a><img src="data:image/png;base64,a">
      <source src="icon.svg"><img src="https://elsewhere.example/portrait.jpg">`, `
      <link rel="icon" href="icon.svg"><link rel="stylesheet" href="assets/site.css">
      <meta property="og:image" content="${origin}icon.svg"><meta name="twitter:image" content="${origin}icon.svg">`));
    files.add('assets/site.css');
    expect(validateSite(pages, files, sitemap, origin)).toEqual([]);
  });

  it.each([
    ['<a href="missing/">Broken link</a>', '', 'missing link target'],
    ['<script src="assets/missing.js"></script>', '', 'missing asset target'],
    ['<a href="/project/sr/">Root absolute</a>', '', 'root-absolute link'],
    ['<img src="/project/icon.svg">', '', 'root-absolute asset'],
    ['<a href="../">Escapes project</a>', '', 'escapes the deployment subpath'],
    ['<a href="sr/#missing">Missing anchor</a>', '', 'missing fragment'],
    ['<a href="#%FF">Invalid encoding</a>', '', 'invalid URL'],
    ['<a href="http://[">Malformed</a>', '', 'invalid URL'],
    ['', '<base href="/">', 'base elements'],
    ['', '<link rel="alternate" hreflang="sr-Latn" href="missing/">', 'no matching localized page'],
    ['', `<link rel="alternate" hreflang="sr-Latn" href="${origin}">`, 'no matching localized page'],
    ['', '<link rel="alternate" hreflang="en" href="http://[">', 'invalid hreflang'],
    ['', '<link rel="alternate" hreflang="en" href="./"><link rel="alternate" hreflang="en" href="./">', 'duplicate hreflang'],
  ])('rejects invalid output: %s %s', (body, head, message) => {
    const { pages, files, sitemap } = fixture();
    pages.set('index.html', page('index.html', body, head));
    expect(validateSite(pages, files, sitemap, origin).join('\n')).toContain(message);
  });

  it('accepts matching hreflang and English x-default targets', () => {
    const { pages, files, sitemap } = fixture();
    pages.set('sr/index.html', page('sr/index.html', '<h1 id="section">Srpski</h1>', `<link rel="alternate" hreflang="en" href="${origin}"><link rel="alternate" hreflang="x-default" href="${origin}">`));
    expect(validateSite(pages, files, sitemap, origin)).toEqual([]);
  });

  it.each([
    ['lang="en"', 'lang="sr"', 'incorrect HTML language'],
    ['<title>Page</title>', '<title> </title>', 'non-empty title'],
    ['<title>Page</title>', '', 'non-empty title'],
    [`<link rel="canonical" href="${origin}">`, '', 'canonical does not match'],
    [`href="${origin}"`, 'href="https://wrong.example/"', 'canonical does not match'],
  ])('rejects bad page metadata (%s)', (before, after, message) => {
    const { pages, files, sitemap } = fixture();
    pages.set('index.html', pages.get('index.html')!.replace(before, after));
    expect(validateSite(pages, files, sitemap, origin).join('\n')).toContain(message);
  });

  it('detects missing required output and an indexable 404', () => {
    const { pages, files, sitemap } = fixture();
    files.delete('.nojekyll');
    pages.set('404.html', pages.get('404.html')!.replace('content="noindex"', 'content="index"'));
    const errors = validateSite(pages, files, sitemap, origin).join('\n');
    expect(errors).toContain('Missing required artifact: .nojekyll');
    expect(errors).toContain('fallback must remain noindex');
  });

  it('finds broken links inside noscript and template content', () => {
    const { pages, files, sitemap } = fixture();
    pages.set('index.html', page('index.html', '<noscript><a href="missing/">Fallback</a></noscript><template><img src="missing.png"></template>'));
    const errors = validateSite(pages, files, sitemap, origin).join('\n');
    expect(errors).toContain('missing link target');
    expect(errors).toContain('missing asset target');
  });

  it.each([
    ['', 'Sitemap contains no URLs'],
    [`<loc>${origin}</loc><loc>${origin}</loc>`, 'Duplicate sitemap URL'],
    [`<loc>${origin}missing/</loc>`, 'no canonical page'],
    [`<loc>${origin}404.html</loc>`, 'no canonical page'],
    ['<loc>https://elsewhere.example/</loc>', 'no canonical page'],
    ['<loc>https://example.com/elsewhere/</loc>', 'Invalid sitemap URL'],
    ['<loc>not-a-url</loc>', 'Invalid sitemap URL'],
    [`<loc>${origin}?q=extra</loc>`, 'no canonical page'],
  ])('rejects invalid sitemaps (%s)', (sitemap, message) => {
    const { pages, files } = fixture();
    expect(validateSite(pages, files, sitemap, origin).join('\n')).toContain(message);
  });

  it('detects stale HTML routes omitted from the sitemap', () => {
    const { pages, files, sitemap } = fixture();
    pages.set('old/index.html', page('old/index.html'));
    files.add('old/index.html');
    expect(validateSite(pages, files, sitemap, origin)).toContain('old/index.html: page missing from sitemap (possibly stale output)');
  });

  it('requires an explicit trailing slash on the deployment base', () => {
    const { pages, files, sitemap } = fixture();
    expect(() => validateSite(pages, files, sitemap, 'https://example.com/project')).toThrow('must end in /');
  });
});
