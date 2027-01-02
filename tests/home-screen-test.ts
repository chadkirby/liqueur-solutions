import { expect, test, type Page } from '@playwright/test';

/** Open the app and wait until it has stored what it needs to work offline. */
async function openAndInstall(page: Page) {
	await page.goto('/new');
	await expect(page.getByPlaceholder('Name your mixture')).toBeVisible();
	await page.evaluate(async () => {
		const { active } = await navigator.serviceWorker.ready;
		if (active?.state === 'activated') return;
		await new Promise<void>((resolve) =>
			active!.addEventListener('statechange', () => active!.state === 'activated' && resolve()),
		);
	});
	await page.reload(); // The service worker handles pages opened after it was installed
	await expect(page.getByPlaceholder('Name your mixture')).toBeVisible();
}

/** The names of the mixtures in the browser's storage */
function savedNames(page: Page) {
	return page.evaluate(
		() =>
			new Promise<string[]>((resolve, reject) => {
				const open = indexedDB.open('signaldb-mixtures');
				open.onerror = () => reject(open.error);
				open.onsuccess = () => {
					const items = open.result.transaction('items').objectStore('items').getAll();
					items.onerror = () => reject(items.error);
					items.onsuccess = () => {
						open.result.close();
						resolve(items.result.map(({ name }) => name));
					};
				};
			}),
	);
}

async function rename(page: Page, name: string) {
	const nameInput = page.getByPlaceholder('Name your mixture');
	await nameInput.fill(name);
	await nameInput.press('Enter');
	await expect.poll(() => savedNames(page)).toContain(name);
}

test('the home screen app opens the last mixture', async ({ page, request, baseURL }) => {
	await page.goto('/new');
	const nameInput = page.getByPlaceholder('Name your mixture');
	await rename(page, 'Older');
	await page.goto('/new');
	await rename(page, 'Limoncello');

	const manifestPath = await page.locator('link[rel=manifest]').getAttribute('href');
	const manifest = await (await request.get(manifestPath!)).json();
	expect(manifest.display).toBe('standalone');
	for (const { src } of manifest.icons) expect((await request.get(src)).ok(), src).toBe(true);

	await page.goto(new URL(manifest.start_url, baseURL).href);
	await expect(nameInput).toHaveValue('Limoncello');
});

test('the home screen app opens the mixture last opened here, not one edited elsewhere', async ({
	page,
}) => {
	await page.goto('/new');
	await rename(page, 'Edited elsewhere');
	await page.goto('/new');
	await rename(page, 'Opened here');
	await page.evaluate(
		() =>
			new Promise<void>((resolve, reject) => {
				const open = indexedDB.open('signaldb-mixtures');
				open.onsuccess = () => {
					const transaction = open.result.transaction('items', 'readwrite');
					const store = transaction.objectStore('items');
					store.getAll().onsuccess = ({ target }) => {
						const items = (target as IDBRequest<any[]>).result;
						const item = items.find(({ name }) => name === 'Edited elsewhere');
						store.put({ ...item, updated: '2100-01-01T00:00:00.000Z' });
					};
					transaction.onerror = () => reject(transaction.error);
					transaction.oncomplete = () => resolve();
				};
			}),
	);
	await page.goto('/mixtures/latest');
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue('Opened here');
});

test('the app opens when the server is failing', async ({ page, context }) => {
	await openAndInstall(page);
	let failures = 0;
	await context.route('**/mixtures/latest', (route) => {
		failures++;
		return route.fulfill({ status: 503, body: 'Down' });
	});
	await page.goto('/mixtures/latest');
	await expect(page.getByPlaceholder('Name your mixture')).toBeVisible();
	expect(failures).toBe(1);
});

test('the home screen app starts a new mixture when there are none', async ({ page }) => {
	await page.goto('/mixtures/latest');
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
});

test('the app works offline', async ({ page, context }) => {
	await openAndInstall(page);
	await context.setOffline(true);
	await expect(page.evaluate(() => fetch('/api/mixtures'))).rejects.toThrow();

	// Open the last mixture and change it
	await page.goto('/mixtures/latest');
	const nameInput = page.getByPlaceholder('Name your mixture');
	await rename(page, 'Made offline');

	// Reload it, where the HTML comes from a page at a different depth
	await page.reload();
	await expect(nameInput).toHaveValue('Made offline');
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);

	await page.goto('/new');
	await expect(nameInput).not.toHaveValue('Made offline');
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
});
