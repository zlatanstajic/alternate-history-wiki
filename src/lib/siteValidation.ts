import { parse, type DefaultTreeAdapterTypes } from 'parse5';

type Element = DefaultTreeAdapterTypes.Element;
type Node = DefaultTreeAdapterTypes.Node;
interface Reference { url: string; kind: 'link' | 'asset' | 'metadata' }
interface Page {
  url: URL;
  lang: string;
  ids: Set<string>;
  references: Reference[];
  alternates: { url: string; lang: string }[];
}

function elements(html: string): Element[] {
  const found: Element[] = [];
  const visit = (node: Node) => {
    if ('tagName' in node) found.push(node);
    if ('childNodes' in node) node.childNodes.forEach(visit);
    if ('content' in node) visit(node.content);
  };
  // Include links in the no-JavaScript remainder lists as well.
  visit(parse(html, { scriptingEnabled: false }));
  return found;
}

function text(node: Node): string {
  if ('value' in node) return node.value;
  return 'childNodes' in node ? node.childNodes.map(text).join('') : '';
}

const attr = (element: Element, name: string): string =>
  element.attrs.find((attribute) => attribute.name === name)?.value ?? '';

/** Validate emitted artifacts without network, filesystem access, or script execution. */
export function validateSite(
  htmlFiles: ReadonlyMap<string, string>,
  files: ReadonlySet<string>,
  sitemap: string,
  siteOrigin: string,
): string[] {
  const base = new URL(siteOrigin);
  if (!base.pathname.endsWith('/')) throw new Error('Site origin must end in /');
  const errors: string[] = [];
  const pages = new Map<string, Page>();
  for (const required of ['index.html', 'sr/index.html', '404.html', 'sitemap.xml', 'robots.txt', '.nojekyll']) {
    if (!files.has(required)) errors.push(`Missing required artifact: ${required}`);
  }

  const localFile = (url: URL): string | null => {
    if (url.origin !== base.origin) return null;
    if (!url.pathname.startsWith(base.pathname)) throw new Error('URL escapes the deployment subpath');
    const relative = decodeURIComponent(url.pathname.slice(base.pathname.length));
    return relative.endsWith('/') || !relative ? `${relative}index.html` : relative;
  };

  for (const [file, html] of htmlFiles) {
    const url = new URL(file.endsWith('index.html') ? file.slice(0, -10) : file, base);
    const nodes = elements(html);
    const lang = attr(nodes.find((node) => node.tagName === 'html')!, 'lang');
    if (lang !== (file.startsWith('sr/') ? 'sr-Latn' : 'en')) errors.push(`${file}: incorrect HTML language ${lang}`);
    const titles = nodes.filter((node) => node.tagName === 'title');
    if (titles.length !== 1 || !text(titles[0]).trim()) errors.push(`${file}: expected one non-empty title`);
    if (nodes.some((node) => node.tagName === 'base')) errors.push(`${file}: base elements override relative URLs`);
    const canonical = nodes.filter((node) => node.tagName === 'link' && attr(node, 'rel') === 'canonical');
    // The noindex catch-all deliberately points its canonical at the home page.
    const expectedCanonical = file === '404.html' ? base.href : url.href;
    if (canonical.length !== 1 || attr(canonical[0], 'href') !== expectedCanonical) errors.push(`${file}: canonical does not match ${expectedCanonical}`);
    if (file === '404.html' && !nodes.some((node) => node.tagName === 'meta' && attr(node, 'name') === 'robots' && attr(node, 'content').split(/\s*,\s*/).includes('noindex'))) {
      errors.push('404.html: fallback must remain noindex');
    }

    const references: Reference[] = [];
    const alternates: Page['alternates'] = [];
    const ids = new Set<string>();
    for (const node of nodes) {
      if (attr(node, 'id')) ids.add(attr(node, 'id'));
      if (node.tagName === 'a') {
        if (attr(node, 'name')) ids.add(attr(node, 'name'));
        if (node.attrs.some((a) => a.name === 'href')) references.push({ url: attr(node, 'href'), kind: 'link' });
      }
      if (['script', 'img', 'source'].includes(node.tagName) && attr(node, 'src')) {
        references.push({ url: attr(node, 'src'), kind: 'asset' });
      }
      if (node.tagName === 'link' && attr(node, 'href')) {
        const rel = attr(node, 'rel');
        references.push({ url: attr(node, 'href'), kind: ['canonical', 'alternate'].includes(rel) ? 'metadata' : 'asset' });
        if (rel === 'alternate' && attr(node, 'hreflang')) alternates.push({ url: attr(node, 'href'), lang: attr(node, 'hreflang') });
      }
      if (node.tagName === 'meta' && ['og:image', 'twitter:image'].includes(attr(node, 'property') || attr(node, 'name'))) {
        references.push({ url: attr(node, 'content'), kind: 'metadata' });
      }
    }
    pages.set(file, { url, lang, ids, references, alternates });
  }

  for (const [file, page] of pages) {
    for (const reference of page.references) {
      try {
        const url = new URL(reference.url, page.url);
        const target = localFile(url);
        if (target === null) continue; // External links are deliberately not fetched.
        if (reference.kind !== 'metadata' && reference.url.startsWith('/')) errors.push(`${file}: root-absolute ${reference.kind}: ${reference.url}`);
        if (!files.has(target)) errors.push(`${file}: missing ${reference.kind} target ${reference.url} (${target})`);
        else if (url.hash && pages.has(target) && !pages.get(target)!.ids.has(decodeURIComponent(url.hash.slice(1)))) {
          errors.push(`${file}: missing fragment ${reference.url}`);
        }
      } catch (error) {
        errors.push(`${file}: invalid URL ${reference.url}: ${(error as Error).message}`);
      }
    }
    const languages = new Set<string>();
    for (const alternate of page.alternates) {
      if (languages.has(alternate.lang)) errors.push(`${file}: duplicate hreflang ${alternate.lang}`);
      languages.add(alternate.lang);
      try {
        const target = localFile(new URL(alternate.url, page.url));
        const expected = alternate.lang === 'x-default' ? 'en' : alternate.lang;
        if (!target || pages.get(target)?.lang !== expected) errors.push(`${file}: hreflang ${alternate.lang} has no matching localized page`);
      } catch {
        errors.push(`${file}: invalid hreflang URL ${alternate.url}`);
      }
    }
  }

  const locations = elements(sitemap).filter((node) => node.tagName === 'loc').map(text);
  const listed = new Set<string>();
  if (!locations.length) errors.push('Sitemap contains no URLs');
  for (const location of locations) {
    if (listed.has(location)) errors.push(`Duplicate sitemap URL: ${location}`);
    listed.add(location);
    try {
      const url = new URL(location);
      const target = localFile(url);
      if (!target || !pages.has(target) || target === '404.html' || pages.get(target)!.url.href !== location) {
        errors.push(`Sitemap URL has no canonical page: ${location}`);
      }
    } catch {
      errors.push(`Invalid sitemap URL: ${location}`);
    }
  }
  for (const [file, page] of pages) {
    if (file !== '404.html' && !listed.has(page.url.href)) errors.push(`${file}: page missing from sitemap (possibly stale output)`);
  }
  return errors;
}
