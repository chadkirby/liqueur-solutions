import { expect, test, type Page } from '@playwright/test';
import { stored } from './stored.js';

async function newMixture(page: Page) {
	await page.goto('/new');
	await expect(page.getByTestId('mixture-totals')).toBeVisible();
}

test('a salt is measured in grams and can be changed to another salt', async ({ page }) => {
	await newMixture(page);
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Salt' }).click();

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

test('the totals stay on screen, and their bar opens the substance table', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 400 });
	await newMixture(page);
	await page.mouse.move(200, 300);
	await page.mouse.wheel(0, 1000);
	const totals = page.getByTestId('mixture-totals');
	await expect(totals.getByTestId('abv-detail')).toBeInViewport();

	const table = page.getByRole('columnheader', { name: 'Substance' });
	await expect(table).toHaveCount(0);
	await page.getByRole('button', { name: 'Details of Totals' }).click();
	await expect(table).toBeVisible();
	const mass = totals.getByTestId('mass-detail').getByRole('button');
	await mass.click();
	await expect(mass).toContainText('oz');
	await expect(table).toBeVisible();
});

test('the menu of spirits sets the name, and leaves the ABV alone', async ({ page }) => {
	await newMixture(page);
	const row = page.getByTestId('mixture-ingredient-accordion-header').first();
	const type = row.getByRole('combobox');
	const name = page.getByRole('textbox', { name: 'Name', exact: true });
	await type.selectOption('gin');
	await expect(row.getByRole('textbox', { name: /^ABV/ })).toHaveValue('40.0');
	await expect(name).toHaveCount(0);

	await type.selectOption('other');
	await expect(name).toBeFocused();
	await expect(name).toHaveValue('gin');
	await page.keyboard.type('Batch 12');
	await expect(type).toHaveValue('other');
	await expect(row).toContainText('Batch 12');
});

test('the buttons in the mixtures list only act when pressed', async ({ page }) => {
	await newMixture(page);
	const firstUrl = page.url();
	await newMixture(page);
	const secondUrl = page.url();
	await page.getByRole('button', { name: 'Mixtures' }).click();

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
	await page.getByRole('button', { name: /^Details of Spirit/ }).click();
	await page.getByTestId('remove-button').first().click();
	await expect(ingredients).toHaveCount(2);
	await undo.click();
	await expect(ingredients).toHaveCount(3);

	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Acid' }).click();
	await expect(ingredients).toHaveCount(4);
	await undo.click();
	await expect(ingredients).toHaveCount(3);

	// What was undone is also what was saved
	const id = new URL(page.url()).pathname.split('/')[1];
	await expect
		.poll(async () =>
			(await stored(page, `ingredient-db-${id}`)).filter(
				({ item }: any) => item.id === 'citric-acid',
			),
		)
		.toEqual([]);
	await page.reload();
	await expect(ingredients).toHaveCount(3);
});

test('adding an ingredient scrolls to it', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 400 });
	await newMixture(page);
	const rows = page.getByTestId('mixture-ingredient-accordion-header');
	const add = page.getByRole('button', { name: 'Add', exact: true });
	const menu = page.getByRole('dialog', { name: 'Add an ingredient' });
	for (const [i, choice] of ['Syrup', 'Salt', 'Citrus juice'].entries()) {
		await add.click();
		await menu.getByText(choice, { exact: true }).click();
		await expect(rows).toHaveCount(4 + i);
		await expect(menu).toHaveCount(0);
		// Above the bottom bar, not just on screen behind it
		await expect
			.poll(async () => {
				const row = (await rows.last().boundingBox())!;
				return row.y + row.height < (await add.boundingBox())!.y && row.y > 90;
			})
			.toBe(true);
	}
});
