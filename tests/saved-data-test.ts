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

/** Answer Clerk's requests, slowly, as it would for someone who is signed in or not. */
async function stubClerk(page: Page, { signedIn }: { signedIn: boolean }) {
	const now = Date.parse(NOW);
	const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString('base64url');
	const iat = Math.floor(now / 1000);
	const claims = { sub: 'user_1', sid: 'sess_1', iat, nbf: iat - 10, exp: iat + 600 };
	const jwt = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(claims)}.c2ln`;
	const user = { object: 'user', id: 'user_1', email_addresses: [], organization_memberships: [] };
	const session = {
		object: 'session',
		id: 'sess_1',
		status: 'active',
		expire_at: now + 1e9,
		abandon_at: now + 1e9,
		last_active_at: now,
		last_active_token: { object: 'token', jwt },
		public_user_data: {},
		user,
	};
	const client = {
		object: 'client',
		id: 'client_1',
		sessions: signedIn ? [session] : [],
		last_active_session_id: signedIn ? session.id : null,
	};
	const environment = {
		object: 'environment',
		auth_config: { single_session_mode: true },
		display_config: { instance_environment_type: 'development' },
		user_settings: { attributes: {}, social: {}, sign_in: {}, sign_up: {}, actions: {} },
	};
	await page.route(/\/\/[^/]*clerk\.[^/]*\/v1\//, async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 200));
		const path = new URL(route.request().url()).pathname;
		let json: object = { response: client, client: null };
		if (path.endsWith('/environment')) json = environment;
		if (path.endsWith('/dev_browser')) json = { id: 'dvb_1', token: 'dvb_1' };
		if (path.endsWith('/touch')) json = { response: session, client };
		if (path.includes('/tokens')) json = { object: 'token', jwt };
		const origin = new URL(page.url()).origin;
		const headers = {
			'access-control-allow-origin': origin,
			'access-control-allow-credentials': 'true',
		};
		return route.fulfill({ headers, json });
	});
}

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
	await stubClerk(page, { signedIn: false });
	await page.goto('/mixtures/latest');
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
});

test('on a new device the home screen app waits for the first sync', async ({ page }) => {
	await stubClerk(page, { signedIn: true });
	await page.clock.setFixedTime(NOW);
	await page.route('**/api/**', async (route) => {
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
	await stubClerk(page, { signedIn: false });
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
	await stubClerk(page, { signedIn: false });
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
	await stubClerk(page, { signedIn: true });
	const deleted: string[] = [];
	await page.route('**/api/**', (route) => {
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
			{ id: 'snapshot', collectionName: 'mixtures', time: 1, items: mixtures } as { id: string },
		],
	});
	await stubClerk(page, { signedIn: false });
	await page.clock.setFixedTime(NOW);
	await page.goto(`/${mixture.id}/edit`);
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue('Saved long ago');
	await page.waitForTimeout(2000); // Long enough for Clerk to load and the cleanup to run
	expect(await savedNames(page)).toHaveLength(mixtures.length);
});
