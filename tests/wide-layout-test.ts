import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 800 } });

test.beforeEach(async ({ page }) => {
	await page.goto('/new');
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
});

test('the mixtures, the editor and the totals are side by side', async ({ page }) => {
	const list = page.getByRole('complementary', { name: 'Mixtures' });
	const totals = page.getByRole('complementary', { name: 'Totals' });
	await expect(list.getByTestId('mixture-row')).toHaveText(/Open now/);
	await expect(totals.getByRole('table')).toContainText('ethanol');
	await expect(page.getByRole('navigation', { name: 'Mixture' })).toHaveCount(0);

	const [left, middle, right] = await Promise.all(
		[list, page.getByRole('main'), totals].map((column) => column.boundingBox()),
	);
	expect(left!.x + left!.width).toBeLessThanOrEqual(middle!.x);
	expect(middle!.x + middle!.width).toBeLessThanOrEqual(right!.x);
});

test('the columns go to the edges of a big window', async ({ page }) => {
	await page.setViewportSize({ width: 1920, height: 1000 });
	const list = await page.getByRole('complementary', { name: 'Mixtures' }).boundingBox();
	const totals = await page.getByRole('complementary', { name: 'Totals' }).boundingBox();
	expect(list!.x).toBe(0);
	expect(totals!.x + totals!.width).toBe(1920);
});

test('totals can be changed in the column, and undone from the top', async ({ page }) => {
	const volume = page.getByRole('textbox', { name: 'Total volume' });
	const before = await volume.inputValue();
	await volume.fill('1500');
	await volume.press('Enter');
	await expect(volume).toHaveValue('1500');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(volume).toHaveValue(before);
});

test('ingredients are added from under the list', async ({ page }) => {
	await page.getByRole('button', { name: 'Add ingredient' }).click();
	await page.getByRole('button', { name: 'Citrus juice' }).click();
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(4);
});

test('a saved mixture is picked in a panel over the page, which closes', async ({ page }) => {
	await page.goto('/new');
	await expect(page.getByTestId('mixture-row')).toHaveCount(2);
	await page.getByRole('button', { name: 'Add ingredient' }).click();
	await page.getByRole('button', { name: /^Saved mixture/ }).click();
	const picker = page.getByRole('dialog', { name: 'Add a mixture' });
	await picker.getByTestId('mixture-row').last().getByRole('button').last().click();
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(4);
	await expect(page.getByRole('dialog')).toHaveCount(0);

	// It can still be edited and opened again
	const volume = page.getByRole('textbox', { name: 'Total volume' });
	await volume.fill('1500');
	await volume.press('Enter');
	await expect(volume).toHaveValue('1500');
	await expect(page.getByTestId('mixture-row').filter({ hasText: 'Open now' })).toBeVisible();
	// Saving takes a moment
	await expect(async () => {
		await page.reload();
		await expect(volume).toHaveValue('1500', { timeout: 2000 });
	}).toPass();
});

test('deleting from the list beside the editor can be undone', async ({ page }) => {
	await page.goto('/new');
	const rows = page.getByTestId('mixture-row');
	await expect(rows).toHaveCount(2);
	await page
		.getByRole('button', { name: /^More for/ })
		.last()
		.click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await expect(rows).toHaveCount(1);
	await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
	await expect(rows).toHaveCount(2);
});

test('narrowing the window gives the phone layout', async ({ page }) => {
	await page.setViewportSize({ width: 800, height: 800 });
	await expect(page.getByRole('navigation', { name: 'Mixture' })).toBeVisible();
	await expect(page.getByRole('complementary')).toHaveCount(0);
	await expect(page.getByTestId('mixture-totals')).toHaveCount(1);
});
