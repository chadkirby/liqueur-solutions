import { expect, test, type Page } from '@playwright/test';

const sharedMixture =
	'gz=H4sIAFnxWGcAA43QTW6DMBAF4Lt4HUUG%2F3OO7qos3OCqVrGN8BgCEXevqeomEpGS1Ugzb77FuyKYe4Ma5OwF0mDQAZ2D64M3HiJq3q%2FIa7fd88G2ec7LRbkQhbMir1oNGjUvIwa%2BtA9dsUZIc4Io6fy5t27ZMXRpe6f4iLGQnNRSEVoruq6Hf3rSYIYC24Vg8w1y0Xu3BIvK1FGpuiJcVJgzgXlmT%2FdyQf04MMJwz1v5XK0wfmRACHzqqJV0T8TJGDD%2Bl4np4%2B1vm85DiFulTsdcJsvuaf0BprabO7cBAAA%3D';

/**
 * Each collection reads IndexedDB twice while it starts up, and a write made during the second
 * read is lost (issue 53). Hold back the second reads, and release the sync databases before the
 * mixtures, so that a write that waits only for the sync databases is lost every time instead of
 * once in a while.
 */
async function slowDownStorage(page: Page) {
	await page.addInitScript(() => {
		const secondReadDelay = (dbName: string) => (dbName.includes('sync-manager') ? 150 : 500);
		const reads = new Map<string, number>();
		const getAll = IDBObjectStore.prototype.getAll;
		IDBObjectStore.prototype.getAll = function (...args) {
			const request = getAll.apply(this, args);
			const dbName = this.transaction.db.name;
			const count = (reads.get(dbName) ?? 0) + 1;
			reads.set(dbName, count);
			if (count === 2) {
				const addEventListener = request.addEventListener.bind(request);
				request.addEventListener = (type: string, listener: any) =>
					addEventListener(type, (event) =>
						setTimeout(() => listener(event), secondReadDelay(dbName)),
					);
			}
			return request;
		};
	});
}

/** Record whether an error was ever on screen, however briefly. */
async function watchForErrorFlash(page: Page) {
	await page.addInitScript(() => {
		(window as any).sawError = false;
		new MutationObserver(() => {
			if (/Error: .*not found/.test(document.body?.textContent ?? '')) {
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
		await slowDownStorage(page);
		const sawError = await watchForErrorFlash(page);
		await page.goto(path);

		const nameInput = page.getByPlaceholder('Name your mixture');
		const ingredients = page.getByTestId('mixture-ingredient-accordion-header');
		await expect(nameInput).toBeVisible();
		await expect(ingredients).not.toHaveCount(0);
		const name = await nameInput.inputValue();
		const ingredientCount = await ingredients.count();
		expect(await sawError(), 'no error while creating').toBe(false);

		await page.reload();
		await expect(nameInput).toHaveValue(name);
		await expect(ingredients).toHaveCount(ingredientCount);
		expect(await sawError(), 'no error while reloading').toBe(false);
	});
}

test('a copy of a mixture survives slow storage and a reload', async ({ page }) => {
	await slowDownStorage(page);
	const sawError = await watchForErrorFlash(page);
	await page.goto(`/Test%20Mixture?${sharedMixture}`);

	const nameInput = page.getByPlaceholder('Name your mixture');
	const ingredients = page.getByTestId('mixture-ingredient-accordion-header');
	await expect(nameInput).toHaveValue('Test Mixture');
	const ingredientCount = await ingredients.count();

	await page.locator('#open-copy-button').click();
	await expect(nameInput).toHaveValue('Test Mixture Copy');
	await expect(ingredients).toHaveCount(ingredientCount);
	expect(await sawError(), 'no error while copying').toBe(false);

	await page.reload();
	await expect(nameInput).toHaveValue('Test Mixture Copy');
	await expect(ingredients).toHaveCount(ingredientCount);
	expect(await sawError(), 'no error while reloading').toBe(false);
});
