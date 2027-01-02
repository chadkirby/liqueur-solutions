import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 664 } });
test.skip(({ browserName }) => browserName !== 'chromium', 'Sends touches through Chromium');

/** Put a finger on a field and slide it up, or down. */
async function drag(page: Page, field: Locator, direction: 'up' | 'down') {
	const box = (await field.boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;
	const session = await page.context().newCDPSession(page);
	await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
	for (let i = 1; i <= 8; i++) {
		const touchPoints = [{ x, y: y + (direction === 'up' ? -12 : 12) * i }];
		await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints });
	}
	await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('dragging a number changes it, and tapping it lets you type', async ({ page }) => {
	await page.goto('/new');
	const field = page
		.getByTestId('mixture-ingredient-accordion-header')
		.first()
		.getByRole('textbox')
		.first();
	const before = Number(await field.inputValue());

	await drag(page, field, 'up');
	expect(Number(await field.inputValue())).toBeGreaterThan(before);
	await expect(page.getByTestId('mixture-ingredient-accordion-details')).toHaveCount(0);

	await field.tap();
	await expect(field).toBeFocused();
});

test('dragging a number works while editing a mixture inside another', async ({ page }) => {
	await page.goto('/new');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Empty mixture' }).click();
	const editor = page.getByRole('dialog', { name: /^Editing/ });
	await expect(editor).toBeVisible();
	// The choices close, and open again for what goes in the empty mixture
	await expect(page.getByRole('dialog', { name: 'Add an ingredient' })).toHaveCount(1);
	await page.getByRole('button', { name: 'Syrup' }).click();
	const field = editor
		.getByTestId('mixture-ingredient-accordion-header')
		.getByRole('textbox')
		.first();
	const before = Number(await field.inputValue());

	await drag(page, field, 'up');
	expect(Number(await field.inputValue())).toBeGreaterThan(before);
});

test('dragging a total down lowers it', async ({ page }) => {
	await page.goto('/new');
	const totals = page.getByTestId('mixture-totals');
	for (const id of ['abv-detail', 'brix-detail']) {
		const field = totals.getByTestId(id).getByRole('textbox');
		const before = Number(await field.inputValue());
		await drag(page, field, 'down');
		expect(Number(await field.inputValue())).toBeCloseTo(before - 0.8, 5);
	}
});
