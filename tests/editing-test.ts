import { expect, test, type Page } from '@playwright/test';

async function newMixture(page: Page) {
	await page.goto('/new');
	await expect(page.getByTestId('mixture-totals')).toBeVisible();
}

test('a salt is measured in grams and can be changed to another salt', async ({ page }) => {
	await newMixture(page);
	await page.getByRole('button', { name: 'Add/Remove' }).click();
	await page.getByTestId('add-button').filter({ hasText: 'salt' }).click();

	const salt = page.getByTestId('mixture-ingredient-accordion-header').last();
	await expect(salt.getByRole('textbox').first()).toHaveValue('1.00');
	await expect(salt).toContainText('g');
	await salt.getByRole('combobox').selectOption('Sodium Chloride');
	await expect(salt.getByRole('combobox')).toHaveValue('sodium-chloride');
});

test('an ABV that cannot be reached says why', async ({ page }) => {
	await newMixture(page);
	const abv = page.getByTestId('mixture-totals').getByTestId('abv-detail').getByRole('textbox');
	await abv.fill('60');
	await abv.press('Enter');
	await expect(page.getByRole('alert')).toHaveText(
		'Can’t reach 60% ABV. The strongest ingredient is 40%.',
	);
	await expect(abv).toHaveValue('26.7');
});

test('switching the unit of the total mass leaves the substance table closed', async ({ page }) => {
	await newMixture(page);
	const mass = page.getByTestId('mixture-totals').getByTestId('mass-detail').getByRole('button');
	await mass.click();
	await expect(mass).toContainText('oz');
	await expect(page.getByRole('columnheader', { name: 'Substance' })).toHaveCount(0);
});

test('the buttons in the mixtures list only act when pressed', async ({ page }) => {
	await newMixture(page);
	const firstUrl = page.url();
	await newMixture(page);
	const secondUrl = page.url();
	await page.getByLabel('Files').click();

	const enabled = (name: string) =>
		page.locator('button:not([disabled])').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) });
	await enabled('Delete').focus();
	await page.keyboard.press('Tab');
	await expect(enabled('Open')).toBeFocused();
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await expect(page.getByRole('heading', { name: 'Saved Mixtures' })).toBeVisible();
	await expect(page).toHaveURL(secondUrl);
	// Nothing was added either
	await expect(page.getByTestId('mixture-ingredient-accordion-header')).toHaveCount(3);

	await enabled('Open').focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(firstUrl);
});

test('undo brings back a removed ingredient, and takes away an added one', async ({ page }) => {
	await newMixture(page);
	const ingredients = page.getByTestId('mixture-ingredient-accordion-header');
	const undo = page.getByRole('button', { name: 'Undo' });
	await expect(ingredients).toHaveCount(3);
	await page.getByRole('button', { name: 'Add/Remove' }).click();

	await page.getByTestId('remove-button').first().click();
	await expect(ingredients).toHaveCount(2);
	await undo.click();
	await expect(ingredients).toHaveCount(3);

	await page.getByTestId('add-button').filter({ hasText: 'acid' }).click();
	await expect(ingredients).toHaveCount(4);
	await undo.click();
	await expect(ingredients).toHaveCount(3);

	// What was undone is also what was saved
	await page.reload();
	await expect(ingredients).toHaveCount(3);
});
