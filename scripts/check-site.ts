import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSite } from '../src/lib/siteValidation';
import { SITE_ORIGIN } from '../src/lib/seo';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
if (!existsSync(dist)) throw new Error('Missing dist/. Run npm run build before npm run check:site.');
const files = new Set<string>();
const html = new Map<string, string>();
function collect(dir = ''): void {
  for (const entry of readdirSync(join(dist, dir), { withFileTypes: true })) {
    const relative = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) collect(relative);
    else if (entry.isFile()) {
      files.add(relative);
      if (relative.endsWith('.html')) html.set(relative, readFileSync(join(dist, relative), 'utf8'));
    }
  }
}
collect();
const sitemap = files.has('sitemap.xml') ? readFileSync(join(dist, 'sitemap.xml'), 'utf8') : '';
const errors = validateSite(html, files, sitemap, SITE_ORIGIN);
if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`✗ ${errors.length} generated-site validation errors`);
  process.exitCode = 1;
} else {
  console.log(`✓ ${html.size} HTML pages: internal links, assets, fragments, languages, canonical/hreflang targets and sitemap validated offline`);
}
