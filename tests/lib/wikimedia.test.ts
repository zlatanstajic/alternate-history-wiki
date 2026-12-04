// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { imageAttribution, portraitSource, validImageAttribution } from '../../src/lib/wikimedia';

const metadata = {
  descriptionurl: 'https://commons.wikimedia.org/wiki/File:Portrait.jpg',
  extmetadata: {
    Artist: { value: '<a href="/wiki/User:Photographer">Photographer &amp; partner</a>' },
    Credit: { value: '<span>Own work</span>' },
    LicenseShortName: { value: 'CC BY-SA 4.0' },
    LicenseUrl: { value: 'http://creativecommons.org/licenses/by-sa/4.0/' },
  },
};

describe('Wikimedia portrait provenance', () => {
  it.each([
    ['https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/A%20portrait.jpg/330px-A_portrait.jpg', 'https://commons.wikimedia.org/w/api.php', 'File:A portrait.jpg'],
    ['https://upload.wikimedia.org/wikipedia/en/4/4a/Portrait.jpg', 'https://en.wikipedia.org/w/api.php', 'File:Portrait.jpg'],
    ['https://upload.wikimedia.org/wikipedia/sr/thumb/a/ab/Portrait.png/180px-Portrait.png', 'https://sr.wikipedia.org/w/api.php', 'File:Portrait.png'],
  ])('resolves the original file for %s', (url, api, title) => {
    expect(portraitSource(url)).toEqual({ api, title });
  });

  it.each(['invalid', 'http://upload.wikimedia.org/wikipedia/commons/a/ab/P.jpg',
    'https://example.com/wikipedia/commons/a/ab/P.jpg', 'https://upload.wikimedia.org/other.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/a/ab/%FF.jpg'])('rejects unsupported URLs: %s', (url) => {
    expect(portraitSource(url)).toBeNull();
  });

  it('extracts plain credits, decodes entities and upgrades legacy license links', () => {
    expect(imageAttribution(metadata)).toEqual({
      author: 'Photographer & partner', credit: 'Own work', license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      sourceUrl: metadata.descriptionurl,
    });
  });

  it('preserves an explicit attribution statement instead of the generic source', () => {
    expect(imageAttribution({ ...metadata, extmetadata: { ...metadata.extmetadata,
      Attribution: { value: 'Credit the museum' }, LicenseShortName: { value: 'CC BY 3.0 de' },
      LicenseUrl: { value: '//creativecommons.org/licenses/by/3.0/de/' },
    } })?.credit).toBe('Credit the museum');
  });

  it.each(['Public domain', 'CC0'])('links the file terms when %s metadata has no license URL', (license) => {
    expect(imageAttribution({ ...metadata, extmetadata: {
      Artist: { value: 'Unknown photographer' }, LicenseShortName: { value: license },
    } })).toEqual({ author: 'Unknown photographer', credit: '', license,
      licenseUrl: metadata.descriptionurl, sourceUrl: metadata.descriptionurl });
  });

  it('retains a public-domain portrait without inventing a missing creator name', () => {
    expect(imageAttribution({ ...metadata, extmetadata: {
      LicenseShortName: { value: 'Public domain' },
    } })?.author).toBe('Creator not listed in file metadata');
  });

  it.each([undefined, {}, { extmetadata: {} }, { ...metadata, extmetadata: {} },
    { ...metadata, extmetadata: { ...metadata.extmetadata, Artist: { value: 4 } } },
    { ...metadata, extmetadata: { ...metadata.extmetadata, LicenseShortName: { value: 'Fair use' } } },
    { ...metadata, extmetadata: { ...metadata.extmetadata, LicenseUrl: { value: '' } } },
  ])('withholds missing or unsupported metadata (%j)', (info) => {
    expect(imageAttribution(info)).toBeNull();
  });

  it.each([null, 'bad', {}, { ...imageAttribution(metadata), author: '' },
    { ...imageAttribution(metadata), license: '' }, { ...imageAttribution(metadata), credit: null },
    { ...imageAttribution(metadata), license: 'Fair use' },
    { ...imageAttribution(metadata), sourceUrl: 'https://example.com/wiki/File:P.jpg' },
    { ...imageAttribution(metadata), sourceUrl: 'http://commons.wikimedia.org/wiki/File:P.jpg' },
    { ...imageAttribution(metadata), sourceUrl: 'https://commons.wikimedia.org/not-a-file' },
    { ...imageAttribution(metadata), licenseUrl: 'javascript:alert(1)' },
    { ...imageAttribution(metadata), sourceUrl: 'invalid' },
  ])('rejects invalid stored credit links and fields (%j)', (credit) => {
    expect(validImageAttribution(credit)).toBe(false);
  });
});
