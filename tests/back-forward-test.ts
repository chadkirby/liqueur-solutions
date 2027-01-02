import { expect, test, type Page } from '@playwright/test';
import { stored } from './stored.js';

const name = (page: Page) => page.getByPlaceholder('Name your mixture');
const rows = (page: Page) => page.getByTestId('mixture-ingredient-accordion-header');
const volume = (page: Page) => rows(page).first().getByRole('textbox').first();
const type = (page: Page) => rows(page).first().getByRole('combobox');

async function setVolume(page: Page, value: string) {
	await volume(page).fill(value);
	await volume(page).press('Enter');
	await expect(volume(page)).toHaveValue(value);
}

test('back and forward show the ingredients of each mixture, not of the other', async ({
	page,
}) => {
	await page.goto('/new');
	await name(page).fill('Original');
	await setVolume(page, '700');
	await type(page).selectOption('gin');
	const original = new URL(page.url()).pathname.split('/')[1];
	await expect
		.poll(async () => JSON.stringify(await stored(page, `ingredient-db-${original}`)))
		.toContain('gin');

	await page.getByRole('button', { name: 'Mixtures' }).click();
	await page.getByRole('button', { name: 'More for Original' }).click();
	await page.getByRole('menuitem', { name: 'Make a copy' }).click();
	await expect(name(page)).toHaveValue('Original Copy');
	await expect(volume(page)).toHaveValue('700');
	await setVolume(page, '300');
	await type(page).selectOption('rum');
	await rows(page).nth(1).getByRole('button').click();
	await page.getByTestId('remove-button').click();
	await expect(rows(page)).toHaveCount(2);
	const copy = new URL(page.url()).pathname.split('/')[1];
	expect(copy).not.toBe(original);

	// The copy has the same ingredient IDs, which is what could mix them up
	const idsOf = async (mixture: string) =>
		(await stored(page, `ingredient-db-${mixture}`)).map(({ id }) => id);
	await expect.poll(async () => (await idsOf(copy)).length).toBeGreaterThan(0);
	expect(await idsOf(original)).toEqual(expect.arrayContaining(await idsOf(copy)));
	await expect
		.poll(async () => JSON.stringify(await stored(page, `ingredient-db-${copy}`)))
		.toContain('rum');

	for (let i = 0; i < 2; i++) {
		await page.goBack();
		await expect(name(page)).toHaveValue('Original');
		await expect(volume(page)).toHaveValue(i ? '650' : '700');
		await expect(type(page)).toHaveValue('gin');
		await expect(rows(page)).toHaveCount(3);
		await setVolume(page, '650');

		await page.goForward();
		await expect(name(page)).toHaveValue('Original Copy');
		await expect(volume(page)).toHaveValue('300');
		await expect(type(page)).toHaveValue('rum');
		await expect(rows(page)).toHaveCount(2);
	}

	// Nothing that is open carries over either
	await rows(page).first().getByRole('button').click();
	await page.getByRole('button', { name: 'Edit contents' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(1);
	await page.goBack();
	await expect(name(page)).toHaveValue('Original');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.getByTestId('remove-button')).toHaveCount(0);

	await page.goForward();
	await expect(name(page)).toHaveValue('Original Copy');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(page.getByRole('dialog', { name: /^Add an ingredient/ })).toBeVisible();
	await page.goBack();
	await expect(name(page)).toHaveValue('Original');
	await expect(page.getByRole('dialog')).toHaveCount(0);
});
