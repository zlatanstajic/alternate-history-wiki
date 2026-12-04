import { test, expect, locales } from './fixtures';

for (const locale of locales) {
  const { copy } = locale;

  test(`${locale.lang}: home navigation, nested tags and credited people hydrate`, async ({ page, baseURL }) => {
    await page.goto(locale.home);
    await expect(page.locator('html')).toHaveAttribute('lang', locale.htmlLang);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(copy.homeTitle);
    // Opening settings requires a working React event handler after SSR.
    await page.getByRole('button', { name: copy.settings, exact: true }).click();
    await expect(page.getByRole('button', { name: copy.settings, exact: true })).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('navigation').getByRole('link', { name: copy.navTimelines, exact: true }).click();
    await expect(page).toHaveURL(new URL(locale.listing, baseURL!).href);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(copy.allTimelines);
    await page.getByRole('navigation').getByRole('link', { name: copy.navPeople, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(copy.allPeople);
    await page.getByRole('navigation').getByRole('link', { name: copy.navTags, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(copy.allTags);

    await page.goto(locale.tag);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Formula 1');
    await expect(page.locator('main .card-list > li').first()).toBeVisible();
    await page.getByRole('navigation').getByRole('link', { name: copy.navHome, exact: true }).click();
    await expect(page).toHaveURL(new URL(locale.home, baseURL!).href);

    await page.goto(locale.person);
    await expect(page.getByRole('link', { name: copy.portraitSource, exact: true })).toBeVisible();
    await expect(page.locator('figcaption')).toContainText('XaviYuahanda');
    await expect(page.getByRole('link', { name: copy.bioSource, exact: true })).toHaveAttribute('href', /^https:\/\/(en|sr)\.wikipedia\.org\//);
  });

  test(`${locale.lang}: search, category and read-state filters survive navigation`, async ({ page, baseURL }) => {
    await page.goto(locale.listing);
    const search = page.getByRole('searchbox', { name: copy.searchAria, exact: true });
    const tag = page.getByRole('combobox', { name: copy.filterTagAria, exact: true });
    const sub = page.getByRole('combobox', { name: copy.filterSubTagAria, exact: true });
    await sub.selectOption('formula-1');
    await expect(tag).toHaveValue('sports');
    const title = await page.locator('#list .list-main > a').first().getAttribute('title');
    expect(title).toBeTruthy();
    await search.fill(title!);
    await page.waitForURL((url) => url.searchParams.get('q') === title);
    await page.reload();
    await expect(search).toHaveValue(title!);
    await expect(sub).toHaveValue('formula-1');
    // A clean URL proves restoration comes from storage, rather than query params.
    await page.goto(locale.listing);
    await expect(search).toHaveValue(title!);
    await expect(sub).toHaveValue('formula-1');
    await page.getByRole('button', { name: copy.resetFilters, exact: true }).click();
    await expect(search).toHaveValue('');
    await expect(tag).toHaveValue('all');
    await expect(sub).toHaveValue('all');
    await expect(page).toHaveURL(new URL(locale.listing, baseURL!).href);

    const card = page.locator('#list > li').first();
    const slug = await card.getAttribute('data-slug');
    await card.getByRole('button').click();
    await expect(card).toHaveClass('read');
    await page.getByRole('button', { name: copy.filterRead, exact: true }).click();
    await expect(page.locator('#list > li')).toHaveCount(1);
    await page.reload();
    await expect(page.locator('#list > li')).toHaveCount(1);
    await expect(page.locator('#list > li')).toHaveAttribute('data-slug', slug!);
    await page.locator('#list .list-main > a').click();
    await page.getByRole('button', { name: copy.markAsUnread, exact: true }).click();
    await expect(page.getByRole('button', { name: copy.markAsRead, exact: true })).toBeVisible();
    await page.goto(locale.listing);
    await expect(page.getByText(copy.noMatches, { exact: true })).toBeVisible();
  });

  test(`${locale.lang}: theme selection persists across reloads and routes`, async ({ page }) => {
    await page.goto(locale.home);
    await page.getByRole('button', { name: copy.settings, exact: true }).click();
    await page.getByRole('button', { name: copy.themeDark, exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.goto(locale.tag);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: copy.settings, exact: true }).click();
    await expect(page.getByRole('button', { name: copy.themeDark, exact: true })).toHaveClass(/active/);
  });

  test.describe(`${locale.lang}: static HTML`, () => {
    test.use({ javaScriptEnabled: false });
    test('article and nested tag content remain readable without JavaScript', async ({ page }) => {
      await page.goto(locale.article);
      await expect(page.locator('html')).toHaveAttribute('lang', locale.htmlLang);
      await expect(page.getByRole('heading', { name: copy.partOne, exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: copy.partTwo, exact: true })).toBeVisible();
      await page.goto(locale.tag);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Formula 1');
      await expect(page.locator('main .card-list > li').first()).toBeVisible();
    });
  });
}
