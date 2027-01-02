import { expect, test } from '@playwright/test';

test.skip(({ browserName }) => browserName !== 'chromium', 'Reads the clipboard');
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test('a short link opens a copy of the mixture', async ({ page }) => {
	let shared = '';
	await page.route('**/api/shares', (route) => {
		shared = route.request().postData()!;
		return route.fulfill({ json: { id: 'k3x9k3x9k3' } });
	});
	await page.route('**/api/shares/k3x9k3x9k3', (route) =>
		route.fulfill({ contentType: 'application/json', body: shared }),
	);

	await page.goto('/new');
	await page.getByPlaceholder('Name your mixture').fill('Limoncello');
	await page.getByRole('button', { name: 'Share' }).click();
	const dialog = page.getByTestId('share-modal');
	await expect(dialog).toContainText('/s/k3x9k3x9k3');
	await expect(dialog.locator('#qr-code').getByRole('img')).toBeVisible();
	await dialog.getByRole('button', { name: 'Copy URL' }).click();
	await expect(dialog.getByRole('status')).toHaveText('Copied to clipboard');
	const link = await page.evaluate(() => navigator.clipboard.readText());
	expect(new URL(link).pathname).toBe('/s/k3x9k3x9k3');

	const original = page.url();
	await page.goto(link);
	await expect(page.getByPlaceholder('Name your mixture')).toHaveValue('Limoncello');
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
	expect(page.url()).not.toBe(original);
});

test('without an account or a working server, sharing gives a long link', async ({ page }) => {
	await page.goto('/new');
	const dialog = page.getByTestId('share-modal');
	for (const [status, text] of [
		[401, 'Sign in to get short ones'],
		[500, 'A short link couldn’t be made'],
	] as const) {
		await page.route('**/api/shares', (route) => route.fulfill({ status, body: '' }));
		await page.getByRole('button', { name: 'Share' }).click();
		await expect(dialog).toContainText(text);
		await dialog.getByRole('button', { name: 'Copy URL' }).click();
		await expect(dialog.getByRole('status')).toHaveText('Copied to clipboard');
		expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('?gz=');
		await page.keyboard.press('Escape');
		await expect(dialog).toHaveCount(0);
	}
});

test('a short link that does not exist says so', async ({ page }) => {
	await page.route('**/api/shares/*', (route) => route.fulfill({ status: 404, body: '' }));
	await page.goto('/s/0000000000');
	await expect(page.getByText('This link doesn’t lead to a mixture')).toBeVisible();
});
