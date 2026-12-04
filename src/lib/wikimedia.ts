import { decodeHTML } from 'entities';

export const BIO_LICENSE = 'CC BY-SA 4.0';
export const BIO_LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/';

export interface ImageAttribution {
  author: string;
  credit: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
}

export interface WikiImageInfo {
  descriptionurl?: string;
  extmetadata?: Record<string, { value?: unknown }>;
}

/** Identify the original file, rather than a size-specific thumbnail. */
export function portraitSource(imageUrl: string): { api: string; title: string } | null {
  try {
    const url = new URL(imageUrl);
    if (url.protocol !== 'https:' || url.hostname !== 'upload.wikimedia.org') return null;
    const match = url.pathname.match(/^\/wikipedia\/(commons|en|sr)\/(?:thumb\/)?[a-f0-9]\/\w{2}\/([^/]+)(?:\/[^/]+)?$/);
    if (!match) return null;
    const [, wiki, filename] = match;
    return {
      api: wiki === 'commons' ? 'https://commons.wikimedia.org/w/api.php' : `https://${wiki}.wikipedia.org/w/api.php`,
      title: `File:${decodeURIComponent(filename)}`,
    };
  } catch {
    return null;
  }
}

/** Never inject the API's HTML credit fragments into the site. */
function plainText(html: unknown): string {
  return typeof html === 'string'
    ? decodeHTML(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
    : '';
}

function supportedLicense(license: string): boolean {
  return license === 'Public domain' || license === 'CC0' ||
    /^CC[ -]BY(?:[ -]SA)?[ -]\d\.\d(?: [a-z]{2})?$/.test(license);
}

/** Restrict automatic reuse to identifiable CC licenses and public-domain files. */
export function imageAttribution(info: WikiImageInfo | undefined): ImageAttribution | null {
  const metadata = info?.extmetadata;
  if (!metadata || !info?.descriptionurl) return null;
  const license = plainText(metadata.LicenseShortName?.value);
  const credit = plainText(metadata.Attribution?.value || metadata.Credit?.value);
  const publicDomain = license === 'Public domain' || license === 'CC0';
  const author = plainText(metadata.Artist?.value) || (publicDomain ? 'Creator not listed in file metadata' : '');
  if (!author || !supportedLicense(license)) return null;
  // Wikimedia metadata still includes legacy http/protocol-relative license links.
  const licenseUrl = (plainText(metadata.LicenseUrl?.value) || (publicDomain ? info.descriptionurl : ''))
    .replace(/^http:\/\//, 'https://').replace(/^\/\//, 'https://');
  const attribution = { author, credit, license, licenseUrl, sourceUrl: info.descriptionurl };
  return validImageAttribution(attribution) ? attribution : null;
}

/** Validate stored credits before exposing their links to the browser. */
export function validImageAttribution(value: unknown): value is ImageAttribution {
  if (!value || typeof value !== 'object') return false;
  const credit = value as ImageAttribution;
  if (typeof credit.author !== 'string' || !credit.author.trim() ||
      typeof credit.license !== 'string' || !supportedLicense(credit.license) ||
      typeof credit.credit !== 'string') return false;
  try {
    const source = new URL(credit.sourceUrl);
    const license = new URL(credit.licenseUrl);
    return source.protocol === 'https:' &&
      ['commons.wikimedia.org', 'en.wikipedia.org', 'sr.wikipedia.org'].includes(source.hostname) &&
      source.pathname.startsWith('/wiki/') && license.protocol === 'https:';
  } catch {
    return false;
  }
}
