import { test as base, expect } from '@playwright/test';
import { en, sr } from '../../src/i18n/strings';

// Every context starts with empty storage. Only the isolated preview server may
// receive requests; remote portrait availability must not affect these tests.
export const test = base.extend<{ browserHealth: void }>({
  browserHealth: [async ({ page, context, baseURL }, use) => {
    const errors: string[] = [];
    const origin = new URL(baseURL!).origin;
    page.on('pageerror', (error) => errors.push(`${new URL(page.url()).pathname}: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`${new URL(page.url()).pathname}: ${message.text()}`);
    });
    page.on('response', (response) => {
      if (new URL(response.url()).origin === origin && response.status() >= 400) {
        errors.push(`HTTP ${response.status()}: ${response.url()}`);
      }
    });
    await context.route('**/*', async (route) => {
      const request = route.request();
      if (new URL(request.url()).origin === origin) await route.continue();
      else if (request.resourceType() === 'image') {
        await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="240"/>' });
      } else {
        errors.push(`Unexpected external request: ${request.url()}`);
        await route.abort();
      }
    });
    await use();
    expect(errors, 'Runtime, hydration, local HTTP and unexpected network errors').toEqual([]);
  }, { auto: true }],
});

export const locales = [
  { lang: 'en', htmlLang: 'en', home: '', listing: 'timelines/', tag: 'tags/sports/formula-1/',
    person: 'people/kimi-raikkonen/', article: 'timelines/ivan-stambolic-was-never-murdered/', copy: en },
  { lang: 'sr', htmlLang: 'sr-Latn', home: 'sr/', listing: 'sr/hronologije/', tag: 'sr/oznake/sport/formula-1/',
    person: 'sr/osobe/kimi-rajkonen/', article: 'sr/hronologije/ivan-stambolic-nikada-nije-ubijen/', copy: sr },
] as const;

export { expect };
