import { expect, test } from '@playwright/test';

/**
 * What SignalDB 1 left in the browser of someone who saved a mixture: one database for each
 * collection. The mixture is old and not starred, to show that loading the app doesn't drop it.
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

test('a mixture saved before the move to SignalDB 2 still opens', async ({ page }) => {
	await page.goto('/favicon.png'); // Same origin, but the app isn't running yet
	await page.evaluate(async (data) => {
		for (const [name, items] of Object.entries(data)) {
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
	}, savedData);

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
