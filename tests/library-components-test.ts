import { expect, test } from '@playwright/test';

test('the row opens and closes its details, but its fields do not', async ({ page }) => {
	await page.goto('/new');
	const row = page.getByTestId('mixture-ingredient-accordion-header').first();
	const details = page.getByTestId('mixture-ingredient-accordion-details');
	const name = details.getByRole('textbox', { name: 'Name' });

	// Spaces and arrow keys belong to the field, not to the row around it
	await row.click({ position: { x: 20, y: 4 } });
	await expect(details).toHaveCount(1);
	await name.click();
	await page.keyboard.type('my  rum');
	await page.keyboard.press('Enter');
	await expect(name).toHaveValue('my  rum');
	await expect(row).toContainText('my rum Spirit');
	await row.getByRole('textbox').first().click();
	await expect(details).toHaveCount(1);

	await row.click({ position: { x: 20, y: 4 } });
	await expect(details).toHaveCount(0);

	// The arrow works from the keyboard
	await page.getByRole('button', { name: 'Details of my rum' }).press('Enter');
	await expect(details).toHaveCount(1);
});

test('can add a saved mixture while editing a mixture inside another', async ({ page }) => {
	await page.goto('/new');
	await expect(page.getByTestId('mixture-list')).toBeVisible();
	await page.goto('/new');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Empty mixture' }).click();

	const editor = page.getByRole('dialog', { name: /^Editing/ });
	await expect(editor).toBeVisible();
	// The choices close, and open again for what goes in the empty mixture
	await expect(page.getByRole('dialog', { name: /^Add an ingredient/ })).toHaveCount(1);
	await page.getByRole('button', { name: 'Saved mixture' }).click();
	const drawer = page.getByRole('dialog', { name: 'Add a mixture' });
	const row = drawer.getByTestId('mixture-row').filter({ hasNotText: 'Open now' });
	// A second tap, before the list closes, doesn't add it twice
	await row
		.getByRole('button')
		.last()
		.evaluate((button: HTMLElement) => {
			button.click();
			button.click();
		});

	await expect(drawer).toBeHidden();
	await expect(editor.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(1);
	await editor.getByRole('button', { name: 'Done' }).click();
	await expect(editor).toBeHidden();
});

test('edits to a spirit can be canceled, and brought back with undo', async ({ page }) => {
	await page.goto('/new');
	const spirit = page.getByTestId('mixture-ingredient-accordion-header').first();
	const volume = spirit.getByRole('textbox').first();
	const editor = page.getByRole('dialog', { name: 'Editing Spirit' });
	async function addWater() {
		await page.getByRole('button', { name: 'Edit contents' }).click();
		await editor.getByRole('button', { name: 'Add ingredient to Spirit' }).click();
		const choices = page.getByRole('dialog', { name: 'Add an ingredient to Spirit' });
		await choices.getByRole('button', { name: 'Water' }).click();
		await expect(editor.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
	}
	await page.getByRole('button', { name: 'Details of Spirit' }).click();
	await expect(volume).toHaveValue('500');

	await addWater();
	await editor.getByRole('button', { name: 'Cancel' }).click();
	await expect(editor).toHaveCount(0);
	await expect(volume).toHaveValue('500');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(volume).not.toHaveValue('500');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(volume).toHaveValue('500');

	await addWater();
	await editor.getByRole('button', { name: 'Done' }).click();
	await expect(editor).toHaveCount(0);
	await expect(volume).not.toHaveValue('500');
});

test('canceling a new empty mixture takes it away', async ({ page }) => {
	await page.goto('/new');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Empty mixture' }).click();
	const choices = page.getByRole('dialog', { name: /^Add an ingredient to/ });
	await choices.getByRole('button', { name: 'Close' }).click();
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);
});

test('copying the link says so', async ({ page, context, browserName }) => {
	test.skip(browserName !== 'chromium', 'Only Chromium lets a test grant clipboard access');
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/new');
	await page.getByRole('button', { name: 'Share' }).click();
	await page.getByRole('button', { name: 'Copy URL' }).click();
	await expect(page.getByRole('status')).toHaveText('Copied to clipboard');
	expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('?gz=');
});

test('opening the share dialog does not highlight a button in it', async ({ page }) => {
	await page.goto('/new');
	await page.getByRole('button', { name: 'Share' }).click();
	await expect(page.getByRole('dialog', { name: 'Share this mixture' })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.locator('#share-button')).toBeFocused();
});
