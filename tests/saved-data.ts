import type { Page } from '@playwright/test';

/**
 * What SignalDB 1 left in the browser of someone who saved a mixture: one database for each
 * collection.
 */
export const savedData = {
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

export async function saveInBrowser(
	page: Page,
	data: Record<string, ({ id: string } & Record<string, unknown>)[]>,
) {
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

/** Answer, slowly, as the server would for someone who is signed in or not. */
export async function stubSession(page: Page, { signedIn }: { signedIn: boolean }) {
	const session = { session: { id: 'session_1' }, user: { id: 'user_1', email: 'a@example.com' } };
	await page.route('**/api/auth/get-session*', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 200));
		return route.fulfill({ json: signedIn ? session : null });
	});
}
