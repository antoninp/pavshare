/** The demo household, walked through as each kind of login. */
import { expect, test, type Page } from '@playwright/test';

const errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const seen: string[] = [];
  errors.set(page, seen);
  page.on('pageerror', (error) => seen.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') seen.push(`console error: ${message.text()}`);
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in as' })).toBeVisible();
});

test.afterEach(async ({ page }) => {
  expect(errors.get(page) ?? []).toEqual([]);
});

async function fitsTheScreen(page: Page, where: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${where} is wider than the screen`).toBeLessThanOrEqual(0);
}

function sections(page: Page) {
  return page.getByRole('navigation', { name: 'Sections' });
}

async function openTab(page: Page, name: string) {
  await sections(page).getByRole('button', { name, exact: true }).click();
  await fitsTheScreen(page, name);
}

async function signInAs(page: Page, name: string | RegExp) {
  await page.getByRole('button', { name }).click();
  await expect(sections(page)).toBeVisible();
}

test('the sign-in screen fits the screen', async ({ page }) => {
  await fitsTheScreen(page, 'Sign in');
});

test.describe('a housemate', () => {
  test.beforeEach(async ({ page }) => {
    await signInAs(page, 'Zoe');
  });

  test('sees what they owe, and the bill in full', async ({ page }) => {
    await expect(page.getByRole('region', { name: 'What you owe' })).toBeVisible();
    await fitsTheScreen(page, 'My share');

    await page.getByRole('button', { name: "+ See the whole house's split" }).first().click();
    await fitsTheScreen(page, "My share with the house's split open");

    await page.getByRole('button', { name: 'Bill in full' }).first().click();
    await expect(page.getByRole('button', { name: /My share/ }).first()).toBeVisible();
    await fitsTheScreen(page, 'Bill in full');

    await page.goBack();
    await expect(page.getByRole('region', { name: 'What you owe' })).toBeVisible();
  });

  test("opens and closes \"I've paid this\" without saving", async ({ page }) => {
    await page.getByRole('button', { name: "I've paid this" }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /Record a payment to/ })).toBeVisible();
    await dialog.getByRole('button', { name: 'No screenshot? Type it in instead' }).click();
    await expect(dialog.getByLabel('Date paid')).toBeVisible();
    await fitsTheScreen(page, "I've paid this");

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('sees the stats', async ({ page }) => {
    await openTab(page, 'Stats');
  });

  test('sees only their own tabs', async ({ page }) => {
    await expect(sections(page).getByRole('button')).toHaveText(['My share', 'Stats']);
  });
});

test.describe('a manager', () => {
  test.beforeEach(async ({ page }) => {
    await signInAs(page, /manager in A$/);
  });

  test('can reach every section', async ({ page }) => {
    for (const name of await sections(page).getByRole('button').allTextContents()) {
      await openTab(page, name.trim());
    }
  });
});

test.describe('the admin', () => {
  test.beforeEach(async ({ page }) => {
    await signInAs(page, 'House admin (full access)');
  });

  test('has every section, and each fits the screen', async ({ page }) => {
    await expect(sections(page).getByRole('button')).toHaveText(['Bills', 'Collect', 'Stats', 'People', 'Settings']);
    for (const name of ['Bills', 'Collect', 'Stats', 'People', 'Settings']) await openTab(page, name);
  });

  test('opens a bill, and comes back to all bills', async ({ page }) => {
    await openTab(page, 'Bills');
    await page.getByRole('main').getByRole('listitem').first().getByRole('button').first().click();
    await expect(page.getByRole('button', { name: 'All bills' })).toBeVisible();
    await fitsTheScreen(page, 'A bill');

    await page.getByRole('button', { name: 'All bills' }).click();
    await expect(page.getByRole('heading', { name: 'Bills', exact: true })).toBeVisible();
  });

  test('opens and closes "Add a bill"', async ({ page }) => {
    await openTab(page, 'Bills');
    await page.getByRole('button', { name: 'Add a bill' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Add a bill' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'No file? Enter it by hand' })).toBeVisible();
    await fitsTheScreen(page, 'Add a bill');

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('closes a sheet with Escape and Back', async ({ page }) => {
    await openTab(page, 'Bills');
    await page.getByRole('button', { name: 'Add a bill' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Add a bill' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Bills', exact: true })).toBeVisible();
  });
});
