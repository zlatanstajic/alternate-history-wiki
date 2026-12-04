import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { test, expect, locales } from './fixtures';

async function tabTo(page: Page, target: Locator, limit = 200): Promise<void> {
  for (let step = 0; step < limit; step++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Could not reach ${await target.getAttribute('aria-label') ?? await target.textContent()} with Tab`);
}

async function audit(page: Page, info: TestInfo, name: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  if (results.violations.length || results.incomplete.length) {
    await info.attach(name, {
      contentType: 'application/json',
      body: JSON.stringify({ url: page.url(), violations: results.violations, incomplete: results.incomplete }, null, 2),
    });
  }
  const violations = results.violations.map(({ id, impact, nodes }) => ({
    id, impact, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
  }));
  expect.soft(violations, `${name}: ${JSON.stringify(violations)}`).toEqual([]);
}

async function selectByKeyboard(page: Page, select: Locator, value: string): Promise<void> {
  await tabTo(page, select);
  const index = await select.locator('option').evaluateAll((options, wanted) =>
    options.findIndex((option) => (option as HTMLOptionElement).value === wanted), value);
  expect(index).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Home');
  for (let step = 0; step < index; step++) await page.keyboard.press('ArrowDown');
  await expect(select).toHaveValue(value);
}

for (const locale of locales) {
  const { copy } = locale;

  for (const theme of ['light', 'dark'] as const) {
    test(`${locale.lang}: ${theme} pages and interactive states pass accessibility checks`, async ({ page }, info) => {
      test.setTimeout(90_000); // Seven routes plus expanded settings and read-card states.
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      const routes = [locale.home, locale.listing, `${locale.home}${locale.lang === 'en' ? 'people/' : 'osobe/'}`,
        `${locale.home}${locale.lang === 'en' ? 'tags/' : 'oznake/'}`, locale.tag, locale.article, locale.person];
      for (const [index, route] of routes.entries()) {
        await page.goto(route);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await audit(page, info, `${locale.lang}-${theme}-page-${index}`);
      }
      await page.goto(locale.home);
      await tabTo(page, page.getByRole('button', { name: copy.settings, exact: true }));
      await page.keyboard.press('Enter');
      await expect(page.locator('.settings-popup')).toBeVisible();
      await audit(page, info, `${locale.lang}-${theme}-open-settings`);
      await page.goto(locale.listing);
      await page.locator('#list > li').first().getByRole('button').click();
      await expect(page.locator('#list > li').first()).toHaveClass('read');
      await audit(page, info, `${locale.lang}-${theme}-marked-read`);
    });
  }

  test(`${locale.lang}: settings and theme controls work with Tab, Enter and Escape`, async ({ page, baseURL }) => {
    await page.goto(locale.home);
    const settings = page.getByRole('button', { name: copy.settings, exact: true });
    await tabTo(page, settings);
    await page.keyboard.press('Enter');
    await expect(settings).toHaveAttribute('aria-expanded', 'true');
    await expect(settings).toHaveAttribute('aria-controls', 'site-settings');
    const dark = page.getByRole('button', { name: copy.themeDark, exact: true });
    await tabTo(page, dark);
    await page.keyboard.press('Enter');
    await expect(dark).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.keyboard.press('Escape');
    await expect(page.locator('.settings-popup')).toHaveCount(0);
    await expect(settings).toBeFocused();
    await page.keyboard.press('Space');
    await expect(settings).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(settings).toBeFocused();
    await page.keyboard.press('Space');
    const otherLanguage = page.getByRole('button', { name: locale.lang === 'en' ? copy.langSerbian : copy.langEnglish, exact: true });
    await tabTo(page, otherLanguage);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new URL(locale.lang === 'en' ? 'sr/' : '', baseURL!).href);
    await expect(page.locator('html')).toHaveAttribute('lang', locale.lang === 'en' ? 'sr-Latn' : 'en');
  });

  test(`${locale.lang}: filters and read controls work without a pointer`, async ({ page }) => {
    await page.goto(locale.listing);
    const search = page.getByRole('searchbox', { name: copy.searchAria, exact: true });
    await tabTo(page, search);
    await page.keyboard.type('no-such-history-smoke-test');
    await expect(page.getByText(copy.noMatches, { exact: true })).toBeVisible();
    const tag = page.getByRole('combobox', { name: copy.filterTagAria, exact: true });
    const sub = page.getByRole('combobox', { name: copy.filterSubTagAria, exact: true });
    await selectByKeyboard(page, tag, 'sports');
    await selectByKeyboard(page, sub, 'formula-1');
    await expect(tag).toHaveValue('sports');
    const reset = page.getByRole('button', { name: copy.resetFilters, exact: true });
    await tabTo(page, reset);
    await page.keyboard.press('Enter');
    await expect(search).toHaveValue('');
    await expect(tag).toHaveValue('all');
    await expect(sub).toHaveValue('all');
    const read = page.locator('#list > li').first().getByRole('button');
    await tabTo(page, read);
    await page.keyboard.press('Space');
    await expect(read).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#list > li').first()).toHaveClass('read');
    await page.keyboard.press('Enter');
    await expect(read).toHaveAttribute('aria-pressed', 'false');
  });

  test(`${locale.lang}: the keyboard pagination fallback becomes visible and loads more`, async ({ page }) => {
    // Exercise the supported fallback without scroll-triggered auto-loading.
    await page.addInitScript(() => Object.defineProperty(window, 'IntersectionObserver', { value: undefined, configurable: true }));
    await page.goto(locale.listing);
    const cards = page.locator('#list > li');
    await expect(cards).toHaveCount(24);
    const more = page.getByRole('button', { name: copy.loadMore, exact: true });
    await tabTo(page, more);
    const bounds = await more.boundingBox();
    expect(bounds?.width).toBeGreaterThan(40);
    expect(bounds?.height).toBeGreaterThan(20);
    await page.keyboard.press('Enter');
    await expect.poll(() => cards.count()).toBeGreaterThan(24);
    await expect(page.getByRole('status')).toContainText(/\d/);
  });
}
