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

function card(page: Page, title: string) {
  return page.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
}

function sections(page: Page) {
  return page.getByRole('navigation', { name: 'Sections' });
}

async function openTab(page: Page, name: string) {
  const tab = sections(page).getByRole('button', { name, exact: true });
  if (await tab.count()) await tab.click();
  else {
    await sections(page).getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('button', { name, exact: true }).last().click();
  }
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

  test('finds the source code in their account', async ({ page }) => {
    await page.getByRole('button', { name: 'Your account' }).click();
    const link = page.getByRole('dialog').getByRole('link', { name: 'Source code' });
    await expect(link).toHaveAttribute('href', 'https://github.com/antoninp/pavshare');
    await fitsTheScreen(page, 'Your account');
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

  test('never sees the houses, which only an admin may change', async ({ page }) => {
    page.once('dialog', (confirm) => void confirm.accept());
    await page.getByRole('button', { name: 'Turn on admin mode' }).click();
    await openTab(page, 'Settings');
    await expect(card(page, 'Kinds of bill')).toBeVisible();
    await expect(card(page, 'Houses')).toHaveCount(0);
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

  test("makes a room's invite link, and stops it", async ({ page }) => {
    await openTab(page, 'People');
    await card(page, 'Rooms').getByRole('button').filter({ hasText: 'Priya' }).first().click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'Make an invite link' }).click();
    await expect(sheet.getByText(/^Works until /)).toBeVisible();
    await expect(sheet.getByRole('link', { name: 'Send on WhatsApp' })).toHaveAttribute('href', /join%2F[A-Za-z0-9_-]{24}/);
    await fitsTheScreen(page, 'Invite link');
    await sheet.getByRole('button', { name: 'Stop this link' }).click();
    await expect(sheet.getByRole('button', { name: 'Make an invite link' })).toBeVisible();
  });

  test('adds, renames and removes a house, but not one with rooms', async ({ page }) => {
    await openTab(page, 'Settings');
    const houses = card(page, 'Houses');
    await houses.getByRole('button', { name: 'Add a house' }).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill('b');
    await expect(dialog.getByText('There is a house B already.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
    await dialog.getByLabel('Name').fill('Granny flat');
    await expect(dialog.getByText('Shown as "House Granny flat", and in messages to the group chat.')).toBeVisible();
    await fitsTheScreen(page, 'A new house');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(houses.getByRole('button', { name: /House Granny flat\s*0 rooms, 0 bills/ })).toBeVisible();

    await houses.getByRole('button', { name: /House Granny flat/ }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill('Cottage');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await houses.getByRole('button', { name: /House Cottage/ }).click();
    page.once('dialog', (confirm) => void confirm.accept());
    await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
    await expect(houses.getByRole('button', { name: /House Cottage/ })).toHaveCount(0);

    await houses.getByRole('button', { name: /House B/ }).click();
    dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Remove' })).toBeDisabled();
    await expect(dialog.getByText('To remove it, move its 2 rooms to another house first.')).toBeVisible();
  });

  test("writes money in the household's currency, and keeps an exact allowance", async ({ page }) => {
    await openTab(page, 'Settings');
    const household = card(page, 'Household');
    await household.getByLabel('Region').selectOption({ label: 'United Kingdom: £1,234.50, 31 Aug 2026' });
    await household.getByLabel('Counts as paid when short by up to').fill('0');
    await household.getByRole('button', { name: 'Save changes' }).click();
    await expect(household.getByText('Saved.')).toBeVisible();

    await openTab(page, 'Bills');
    await expect(page.getByRole('main').getByText(/^£[\d,]+\.\d\d$/).first()).toBeVisible();
    await expect(page.getByRole('main').getByText(/^\$[\d,]+\.\d\d$/)).toHaveCount(0);

    await openTab(page, 'Settings');
    await expect(card(page, 'Household').getByLabel('Counts as paid when short by up to')).toHaveValue('0.00');
  });

  test('reads a screenshot of a bill without reaching any other site', async ({ page, baseURL }) => {
    test.setTimeout(120_000);
    const elsewhere: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (!url.startsWith(baseURL!) && !url.startsWith('blob:') && !url.startsWith('data:')) elsewhere.push(url);
    });

    await openTab(page, 'Bills');
    await page.getByRole('button', { name: 'Add a bill' }).click();
    await page.locator('input[type=file]').first().setInputFiles('browser-tests/sample-bill.png');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Mercury NZ')).toBeVisible({ timeout: 90_000 });
    await expect(dialog.getByRole('textbox', { name: 'Charge' }).first()).toHaveValue('Electricity');
    expect(elsewhere).toEqual([]);
  });

  test('remembers a line renamed while adding a bill, for new bills of that kind', async ({ page }) => {
    test.setTimeout(120_000);
    await openTab(page, 'Bills');
    await page.getByRole('button', { name: 'Add a bill' }).click();
    await page.locator('input[type=file]').first().setInputFiles('browser-tests/sample-bill.png');
    const dialog = page.getByRole('dialog');
    const charge = dialog.getByRole('textbox', { name: 'Charge' }).first();
    await expect(charge).toHaveValue('Electricity', { timeout: 90_000 });

    await charge.fill('Power');
    await dialog.getByRole('button', { name: 'Call it “Power” on new Mercury bills' }).click();
    await expect(dialog.getByText('New Mercury bills will say “Power”.')).toBeVisible();
    await fitsTheScreen(page, 'Add a bill, with a line remembered');
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await openTab(page, 'Settings');
    const reads = card(page, 'Bills the app reads');
    await expect(reads.getByText('1 line renamed')).toBeVisible();
    await reads.getByRole('button', { name: /Mercury/ }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByLabel('Electricity')).toHaveValue('Power');
    await fitsTheScreen(page, 'Mercury bills in Settings');
    await sheet.getByLabel('Electricity').fill('');
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(reads.getByText('As on the bill').first()).toBeVisible();
    await expect(reads.getByText('1 line renamed')).toHaveCount(0);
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
