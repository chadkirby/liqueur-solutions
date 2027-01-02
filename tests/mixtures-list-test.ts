import { expect, test, type Page } from '@playwright/test';
import { stubSession } from './saved-data.js';
import { stored } from './stored.js';

const savedNames = async (page: Page) =>
	(await stored<{ id: string; name: string }>(page, 'mixtures')).map(({ name }) => name);

/** Make a mixture with a name of its own, and leave it open. */
async function newMixture(page: Page, name: string) {
	await page.goto('/new');
	const field = page.getByPlaceholder('Name your mixture');
	await field.fill(name);
	await expect.poll(() => savedNames(page)).toContain(name);
	return page.url();
}

const openList = (page: Page) => page.getByRole('button', { name: 'Mixtures' }).click();
const row = (page: Page, name: string) => page.getByTestId('mixture-row').filter({ hasText: name });

async function signIn(page: Page) {
	await stubSession(page, { signedIn: true });
	await page.route(/\/api\/(mixtures|ingredients)/, (route) => route.abort());
}

async function choose(page: Page, name: string, item: string) {
	await page.getByRole('button', { name: `More for ${name}` }).click();
	await page.getByRole('menuitem', { name: item }).click();
}

test('tapping a mixture opens it, and the keyboard only acts when pressed', async ({ page }) => {
	const first = await newMixture(page, 'Limoncello');
	const second = await newMixture(page, 'Falernum');
	await openList(page);
	await expect(row(page, 'Falernum')).toContainText('Open now');
	await expect(row(page, 'Limoncello')).toContainText('27% ABV, 11% sweet · today');

	await page.getByRole('button', { name: 'Save Limoncello' }).focus();
	for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
	await expect(page).toHaveURL(second);
	await expect(page.getByTestId('mixture-row')).toHaveCount(2);

	await row(page, 'Limoncello').getByRole('link').click();
	await expect(page).toHaveURL(first);
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue('Limoncello');
});

test('saving a mixture moves it out of Recent, and search finds it', async ({ page }) => {
	await signIn(page); // Saving takes an account
	await newMixture(page, 'Limoncello');
	await newMixture(page, 'Falernum');
	await openList(page);
	const saved = page.getByRole('region', { name: 'Saved' });
	const recent = page.getByRole('region', { name: 'Recent' });
	await expect(recent).toContainText('deleted after 30 days');
	await expect(saved).toHaveCount(0);
	await page.getByRole('button', { name: 'Save Limoncello' }).click();
	await expect(saved.getByTestId('mixture-row')).toHaveText(/Limoncello/);
	await expect(recent.getByTestId('mixture-row')).toHaveText(/Falernum/);

	const search = page.getByRole('searchbox');
	await search.fill('LIMON');
	await expect(page.getByTestId('mixture-row')).toHaveText(/Limoncello/);
	await search.fill('absinthe');
	await expect(page.getByText('Nothing matches “absinthe”.')).toBeVisible();
});

test('a deleted mixture can be brought back, star and all', async ({ page }) => {
	await signIn(page); // Saving takes an account
	const url = await newMixture(page, 'Limoncello');
	await newMixture(page, 'Falernum');
	await openList(page);
	await page.getByRole('button', { name: 'Save Limoncello' }).click();
	await choose(page, 'Limoncello', 'Delete');
	await expect(row(page, 'Limoncello')).toHaveCount(0);
	// The message outlasts the list
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.getByRole('status')).toContainText('Deleted “Limoncello”');
	await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByRole('status')).toHaveCount(0);

	await openList(page);
	await expect(page.getByRole('region', { name: 'Saved' }).getByTestId('mixture-row')).toHaveText(
		/Limoncello/,
	);
	await expect.poll(() => savedNames(page)).toContain('Limoncello');
	await page.goto(url);
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue('Limoncello');
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
});

test('two deleted mixtures can both be brought back', async ({ page }) => {
	for (const name of ['Limoncello', 'Amaretto', 'Falernum']) await newMixture(page, name);
	await openList(page);
	await choose(page, 'Limoncello', 'Delete');
	await choose(page, 'Amaretto', 'Delete');
	await expect(page.getByTestId('mixture-row')).toHaveCount(1);
	const message = (name: string) => page.getByRole('status').filter({ hasText: name });
	await message('Limoncello').getByRole('button', { name: 'Undo' }).click();
	await expect(row(page, 'Limoncello')).toBeVisible();
	await message('Amaretto').getByRole('button', { name: 'Undo' }).click();
	await expect(row(page, 'Amaretto')).toBeVisible();
	await expect(page.getByRole('status')).toHaveCount(0);
	await expect
		.poll(async () => (await savedNames(page)).toSorted())
		.toEqual(['Amaretto', 'Falernum', 'Limoncello']);
});

test('asks before deleting a mixture that could not be brought back', async ({ page }) => {
	const url = await newMixture(page, 'Limoncello');
	const id = new URL(url).pathname.split('/')[1];
	await expect.poll(async () => (await stored(page, `ingredient-db-${id}`)).length).toBe(6);
	await newMixture(page, 'Falernum');
	await page.evaluate(async (name) => {
		const db = await new Promise<IDBDatabase>((resolve) => {
			const request = indexedDB.open(name);
			request.onsuccess = () => resolve(request.result);
		});
		const transaction = db.transaction('items', 'readwrite');
		transaction.objectStore('items').clear();
		await new Promise<void>((resolve) => (transaction.oncomplete = () => resolve()));
		db.close();
	}, `signaldb-ingredient-db-${id}`);

	await openList(page);
	await choose(page, 'Limoncello', 'Delete');
	await expect(page.getByRole('status')).toContainText('deleting it can’t be undone');
	await expect(row(page, 'Limoncello')).toBeVisible();
	await page.getByRole('button', { name: 'Delete anyway' }).click();
	await expect(row(page, 'Limoncello')).toHaveCount(0);
	await expect(page.getByRole('status')).toHaveText('Deleted “Limoncello”');
	await expect.poll(() => savedNames(page)).toEqual(['Falernum']);
});

test('a deleted mixture is gone after a reload', async ({ page }) => {
	await newMixture(page, 'Limoncello');
	await newMixture(page, 'Falernum');
	await openList(page);
	await choose(page, 'Limoncello', 'Delete');
	await expect(page.getByRole('status')).toContainText('Deleted “Limoncello”');
	await expect.poll(() => savedNames(page)).toEqual(['Falernum']);
	await page.reload();
	await openList(page);
	await expect(page.getByTestId('mixture-row')).toHaveText(/Falernum/);
});

test('a mixture can be added to the open one, but not to itself', async ({ page }) => {
	await newMixture(page, 'Limoncello');
	await newMixture(page, 'Falernum');
	await openList(page);
	await page.getByRole('button', { name: 'More for Falernum' }).click();
	for (const name of ['Add to current mixture', 'Delete']) {
		await expect(page.getByRole('menuitem', { name })).toBeDisabled();
	}
	await page.keyboard.press('Escape');
	await choose(page, 'Limoncello', 'Add to current mixture');
	const rows = page.getByTestId('mixture-ingredient-accordion-header');
	await expect(rows).toHaveCount(4);
	await expect(rows.last()).toContainText('Limoncello');
});
