import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { stubSession } from './saved-data.js';

const sharedMixture =
	'gz=H4sIAFnxWGcAA43QTW6DMBAF4Lt4HUUG%2F3OO7qos3OCqVrGN8BgCEXevqeomEpGS1Ugzb77FuyKYe4Ma5OwF0mDQAZ2D64M3HiJq3q%2FIa7fd88G2ec7LRbkQhbMir1oNGjUvIwa%2BtA9dsUZIc4Io6fy5t27ZMXRpe6f4iLGQnNRSEVoruq6Hf3rSYIYC24Vg8w1y0Xu3BIvK1FGpuiJcVJgzgXlmT%2FdyQf04MMJwz1v5XK0wfmRACHzqqJV0T8TJGDD%2Bl4np4%2B1vm85DiFulTsdcJsvuaf0BprabO7cBAAA%3D';

/**
 * A collection looks empty until it has read IndexedDB, so a page that doesn't wait for that shows
 * an error or saves over what is there (issue 53). Hold back the reads, and release the sync
 * databases before the mixtures, so that a page that waits only for the sync databases fails every
 * time instead of once in a while.
 *
 * Returns a check that the reads were held back, so the tests can't quietly stop testing the race
 * if the way SignalDB loads changes.
 */
async function slowDownStorage(page: Page) {
	await page.addInitScript(() => {
		const readDelay = (dbName: string) => (dbName.includes('sync-manager') ? 150 : 500);
		const reads = new Map<string, number>();
		const delayed: string[] = ((window as any).delayedDatabases = []);
		const getAll = IDBObjectStore.prototype.getAll;
		IDBObjectStore.prototype.getAll = function (...args) {
			const request = getAll.apply(this, args);
			const dbName = this.transaction.db.name;
			const count = (reads.get(dbName) ?? 0) + 1;
			reads.set(dbName, count);
			if (count === 1) {
				const addEventListener = request.addEventListener.bind(request);
				request.addEventListener = (type: string, listener: any, options?: any) =>
					addEventListener(
						type,
						(event) => {
							delayed.push(dbName);
							setTimeout(() => listener(event), readDelay(dbName));
						},
						options,
					);
			}
			return request;
		};
	});
	return async () => {
		const delayed = await page.evaluate(() => (window as any).delayedDatabases as string[]);
		for (const name of ['sync-manager', 'signaldb-mixtures', 'signaldb-ingredient-db-']) {
			expect(delayed, `${name} was slowed down`).toContainEqual(expect.stringContaining(name));
		}
	};
}

/** Record whether an error was ever on screen, however briefly. */
async function watchForErrorFlash(page: Page) {
	await page.addInitScript(() => {
		(window as any).sawError = false;
		new MutationObserver(() => {
			if (/Error: /.test(document.body?.textContent ?? '')) {
				(window as any).sawError = true;
			}
		}).observe(document, { childList: true, subtree: true, characterData: true });
	});
	return () => page.evaluate(() => (window as any).sawError as boolean);
}

for (const [description, path] of [
	['a new mixture', '/new'],
	['a shared mixture', `/Test%20Mixture?${sharedMixture}`],
	['a mixture from a /view link', `/view?name=Test&${sharedMixture}`],
]) {
	test(`${description} survives slow storage and a reload`, async ({ page }) => {
		const expectSlowStorage = await slowDownStorage(page);
		const sawError = await watchForErrorFlash(page);
		await page.goto(path);

		const nameInput = page.getByPlaceholder('Name your mixture');
		const ingredients = page.getByTestId('mixture-ingredient-accordion-header');
		await expect(nameInput).toBeVisible();
		await expect(ingredients).not.toHaveCount(0);
		const name = await nameInput.inputValue();
		const ingredientCount = await ingredients.count();
		expect(await sawError(), 'no error while creating').toBe(false);
		await expectSlowStorage();

		await page.reload();
		await expect(nameInput).toHaveValue(name);
		await expect(ingredients).toHaveCount(ingredientCount);
		expect(await sawError(), 'no error while reloading').toBe(false);
	});
}

test('a copy of a mixture survives slow storage and a reload', async ({ page }) => {
	const expectSlowStorage = await slowDownStorage(page);
	const sawError = await watchForErrorFlash(page);
	await page.goto(`/Test%20Mixture?${sharedMixture}`);

	const nameInput = page.getByPlaceholder('Name your mixture');
	const ingredients = page.getByTestId('mixture-ingredient-accordion-header');
	await expect(nameInput).toHaveValue('Test Mixture');
	const ingredientCount = await ingredients.count();

	await page.getByRole('button', { name: 'Mixtures' }).click();
	await page.getByRole('button', { name: 'More for Test Mixture' }).click();
	await page.getByRole('menuitem', { name: 'Make a copy' }).click();
	await expect(nameInput).toHaveValue('Test Mixture Copy');
	await expect(ingredients).toHaveCount(ingredientCount);
	expect(await sawError(), 'no error while copying').toBe(false);
	await expectSlowStorage();

	await page.reload();
	await expect(nameInput).toHaveValue('Test Mixture Copy');
	await expect(ingredients).toHaveCount(ingredientCount);
	expect(await sawError(), 'no error while reloading').toBe(false);
});

test('importing a file saves each distinct mixture once', async ({ page }) => {
	await stubSession(page, { signedIn: true }); // Starring takes an account
	await page.route(/\/api\/(mixtures|ingredients)/, (route) => route.abort());
	const expectSlowStorage = await slowDownStorage(page);
	const sawError = await watchForErrorFlash(page);
	await page.goto('/new');
	const originalName = await page.getByPlaceholder('Name your mixture').inputValue();
	await page.getByRole('button', { name: 'Mixtures' }).click();

	// Star the new mixture and export it, to get a file in the current format.
	await page.getByRole('button', { name: `Save ${originalName}` }).click();
	const downloadPromise = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Export saved mixtures' }).click();
	const [exported] = JSON.parse(await readFile(await (await downloadPromise).path(), 'utf8'));
	const named = (id: string, name: string) => ({ ...exported, mx: { ...exported.mx, id, name } });

	await page.locator('input[type=file]').setInputFiles({
		name: 'saved-mixtures.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify([
				named('import-1', 'First import'),
				named('import-2', 'First import'),
				named('import-3', 'Second import'),
			]),
		),
	});

	// The items are imported in order, so the duplicate has been handled once the last one shows.
	await expect(page.getByText('Second import', { exact: true })).toBeVisible();
	await expect(page.getByText('First import', { exact: true })).toHaveCount(1);
	await expectSlowStorage();

	await page.goto('/import-3/edit');
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue('Second import');
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).not.toHaveCount(0);
	expect(await sawError(), 'no error while opening the import').toBe(false);
});

test('an invalid mixture ID shows an error without creating a database', async ({ page }) => {
	await page.goto('/not%20an%20id/edit');
	await expect(page.getByText('Error: Mixture with ID not an id not found')).toBeVisible();
	const databases = await page.evaluate(async () =>
		(await indexedDB.databases()).map(({ name }) => name),
	);
	expect(databases.filter((name) => name?.includes('ingredient-db'))).toEqual([]);
});
