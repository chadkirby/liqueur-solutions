import { expect, test, type Page } from '@playwright/test';

/**
 * What SignalDB 1 left in the browser of someone who saved a mixture: one database for each
 * collection.
 */
const savedData = {
	'signaldb-mixtures': [
		{
			id: '-aS74caGamuJVO7P',
			name: 'Saved long ago',
			desc: '53.3 proof 10.6 ºBx liqueur',
			rootIngredientId: '5ZQPsj5T',
			updated: '2025-07-01T12:00:00.000Z',
			hash: '1cvevf',
			starred: false,
		},
	],
	'signaldb-ingredient-db--aS74caGamuJVO7P': [
		{
			id: '5ZQPsj5T',
			item: {
				ingredients: [
					{ id: 'bHf90DhP', mass: 473.85, name: '' },
					{ id: 'N8GlO2ds', mass: 200, name: '' },
					{ id: 'pGhK5Num', mass: 80, name: '' },
				],
			},
		},
		{
			id: 'bHf90DhP',
			item: {
				ingredients: [
					{ id: 'XKB26SUB', mass: 157.86, name: 'ethanol' },
					{ id: 'mTDAYK-y', mass: 315.99, name: 'water' },
				],
			},
		},
		{ id: 'N8GlO2ds', item: { id: 'water' } },
		{ id: 'pGhK5Num', item: { id: 'sucrose' } },
		{ id: 'XKB26SUB', item: { id: 'ethanol' } },
		{ id: 'mTDAYK-y', item: { id: 'water' } },
	],
};

async function saveInBrowser(page: Page, data: Record<string, { id: string }[]>) {
	await page.goto('/favicon.png'); // Same origin, but the app isn't running yet
	await page.evaluate(async (databases) => {
		for (const [name, items] of Object.entries(databases)) {
			await new Promise<void>((resolve, reject) => {
				const request = indexedDB.open(name, 1);
				request.onerror = () => reject(request.error);
				request.onupgradeneeded = () => {
					const store = request.result.createObjectStore('items', { keyPath: 'id' });
					for (const item of items) store.put(item);
				};
				request.onsuccess = () => {
					request.result.close();
					resolve();
				};
			});
		}
	}, data);
}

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

test('unstarred mixtures are deleted after 30 days, unless one is open', async ({ page }) => {
	await saveInBrowser(page, { ...savedData, 'signaldb-mixtures': mixtures });
	await page.clock.setFixedTime('2027-03-15T12:00:00Z');
	await page.goto(`/${mixture.id}/edit`);
	await expect.poll(() => savedNames(page)).toEqual(['Recent', 'Saved long ago', 'Starred']);
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue('Saved long ago');
});

test('mixtures of someone who has signed in are kept until the next sync', async ({ page }) => {
	await saveInBrowser(page, {
		...savedData,
		'signaldb-mixtures': mixtures,
		'signaldb-default-sync-manager-snapshots': [
			{ id: 'snapshot', collectionName: 'mixtures', time: 1, items: mixtures } as { id: string },
		],
	});
	await page.clock.setFixedTime('2027-03-15T12:00:00Z');
	await page.goto(`/${mixture.id}/edit`);
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue('Saved long ago');
	await page.waitForTimeout(1000);
	expect(await savedNames(page)).toHaveLength(mixtures.length);
});
