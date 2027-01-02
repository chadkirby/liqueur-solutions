import { expect, test, type Page } from '@playwright/test';
import { savedData, saveInBrowser, stubSession } from './saved-data.js';

test('a mixture saved before the move to SignalDB 2 still opens', async ({ page }) => {
	await saveInBrowser(page, savedData);

	await page.goto('/-aS74caGamuJVO7P/edit');
	const nameInput = page.getByPlaceholder('Name your mixture');
	await expect(nameInput).toHaveValue('Saved long ago');
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
	const totals = page.getByTestId('mixture-totals');
	await expect(totals.getByTestId('abv-detail').getByRole('textbox')).toHaveValue('26.7');

	await page.reload();
	await expect(nameInput).toHaveValue('Saved long ago');
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
});

test('editing a mixture keeps the star it was just given', async ({ page }) => {
	await stubSession(page, { signedIn: true });
	await page.route('**/api/mixtures*', (route) => route.abort());
	await page.goto('/new');
	await page.getByTestId('mixture-list').getByRole('button').first().click();
	await expect(page.locator('#saved-star')).toBeVisible();
	const nameInput = page.getByPlaceholder('Name your mixture');
	await nameInput.fill('Still starred');
	await page.waitForTimeout(500); // The name is saved shortly after typing stops
	await page.reload();
	await expect(nameInput).toHaveValue('Still starred');
	await expect(page.locator('#saved-star')).toBeVisible();
});

const savedNames = (page: Page) =>
	page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve) => {
			const request = indexedDB.open('signaldb-mixtures');
			request.onsuccess = () => resolve(request.result);
		});
		const mixtures = await new Promise<{ name: string }[]>((resolve) => {
			const request = db.transaction('items').objectStore('items').getAll();
			request.onsuccess = () => resolve(request.result);
		});
		db.close();
		return mixtures.map(({ name }) => name).sort();
	});

const NOW = '2027-03-15T12:00:00Z';
const [mixture] = savedData['signaldb-mixtures'];
const mixtures = [
	{ ...mixture, updated: '2027-02-01T12:00:00.000Z' },
	{ ...mixture, id: 'old-temp', name: 'Old', updated: '2027-02-01T12:00:00.000Z' },
	{
		...mixture,
		id: 'old-star',
		name: 'Starred',
		updated: '2025-07-01T12:00:00.000Z',
		starred: true,
	},
	{ ...mixture, id: 'new-temp', name: 'Recent', updated: '2027-03-01T12:00:00.000Z' },
];

test('a mixture whose ingredients have not synced yet waits for a slow server', async ({
	page,
}) => {
	await saveInBrowser(page, { 'signaldb-mixtures': [mixture] });
	await page.route('**/with-ingredients', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 2500));
		await route.fulfill({
			json: {
				storeId: mixture.id,
				serverMixture: mixture,
				serverIngredients:
					savedData[`signaldb-ingredient-db-${mixture.id}` as keyof typeof savedData],
				serverErrors: [],
			},
		});
	});
	await page.goto(`/${mixture.id}/edit`);
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
});

test('the home screen app starts a new mixture when there are none', async ({ page }) => {
	await stubSession(page, { signedIn: false });
	await page.goto('/mixtures/latest');
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
});

test('on a new device the home screen app waits for the first sync', async ({ page }) => {
	await stubSession(page, { signedIn: true });
	await page.clock.setFixedTime(NOW);
	await page.route(/\/api\/(mixtures|ingredients)/, async (route) => {
		const path = new URL(route.request().url()).pathname;
		if (route.request().method() !== 'GET') return route.fulfill({ json: { ok: true } });
		const ingredients = savedData['signaldb-ingredient-db--aS74caGamuJVO7P'];
		if (path === '/api/mixtures') {
			await new Promise((resolve) => setTimeout(resolve, 500));
			return route.fulfill({ json: mixtures });
		}
		if (!path.endsWith('/with-ingredients')) return route.fulfill({ json: ingredients });
		const serverMixture = mixtures.find(({ id }) => path.includes(id))!;
		return route.fulfill({
			json: {
				storeId: serverMixture.id,
				serverMixture,
				serverIngredients: ingredients,
				serverErrors: [],
			},
		});
	});
	await page.goto('/mixtures/latest');
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue('Recent');
	expect(await savedNames(page)).toEqual(expect.arrayContaining(['Recent', 'Starred']));
	expect((await savedNames(page)).length).toBeLessThanOrEqual(mixtures.length);
});

test('the last mixture is not cleaned up while it opens', async ({ page }) => {
	await saveInBrowser(page, { ...savedData, 'signaldb-mixtures': mixtures });
	await page.evaluate((id) => localStorage.setItem('lastOpened', id), mixture.id);
	await stubSession(page, { signedIn: false });
	await page.clock.setFixedTime(NOW);
	await page.route('**/with-ingredients', async (route) => {
		// Hold the page back until the cleanup has run
		await expect.poll(() => savedNames(page)).not.toContain('Old');
		await route.fulfill({ status: 503 });
	});
	await page.goto('/mixtures/latest');
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue(mixture.name);
});

test('unstarred mixtures are deleted after 30 days, unless one is open', async ({ page }) => {
	await saveInBrowser(page, {
		...savedData,
		'signaldb-mixtures': mixtures,
		'signaldb-ingredient-db-old-temp': [{ id: '5ZQPsj5T' }],
	});
	await stubSession(page, { signedIn: false });
	await page.clock.setFixedTime(NOW);
	await page.goto(`/${mixture.id}/edit`);
	await expect.poll(() => savedNames(page)).toEqual(['Recent', 'Saved long ago', 'Starred']);
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue('Saved long ago');
	const ingredientDatabases = () =>
		page.evaluate(async () =>
			(await indexedDB.databases())
				.map(({ name }) => name)
				.filter((name) => /ingredient/.test(name!)),
		);
	await expect.poll(ingredientDatabases).toEqual([`signaldb-ingredient-db-${mixture.id}`]);
});

test('a star added on another device counts before the first sync', async ({ page }) => {
	await saveInBrowser(page, { ...savedData, 'signaldb-mixtures': mixtures });
	await stubSession(page, { signedIn: true });
	const deleted: string[] = [];
	await page.route(/\/api\/(mixtures|ingredients)/, (route) => {
		const path = new URL(route.request().url()).pathname;
		if (route.request().method() === 'DELETE') deleted.push(path);
		const onServer = mixtures
			.filter(({ id }) => !deleted.includes(`/api/mixtures/${id}`))
			.map((item) => ({ ...item, starred: item.id !== 'old-temp' }));
		return route.fulfill({ json: path === '/api/mixtures' ? onServer : [] });
	});
	await page.clock.setFixedTime(NOW);
	await page.goto('/');
	await expect.poll(() => deleted).toEqual(['/api/mixtures/old-temp']);
	expect(await savedNames(page)).toEqual(['Recent', 'Saved long ago', 'Starred']);
});

test('mixtures of someone who has signed in are kept until the next sync', async ({ page }) => {
	await saveInBrowser(page, {
		...savedData,
		'signaldb-mixtures': mixtures,
		'signaldb-default-sync-manager-snapshots': [
			{ id: 'snapshot', collectionName: 'mixtures', time: 1, items: mixtures },
		],
	});
	await stubSession(page, { signedIn: false });
	await page.clock.setFixedTime(NOW);
	await page.goto(`/${mixture.id}/edit`);
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue('Saved long ago');
	await page.waitForTimeout(2000); // Long enough for the session to load and the cleanup to run
	expect(await savedNames(page)).toHaveLength(mixtures.length);
});
