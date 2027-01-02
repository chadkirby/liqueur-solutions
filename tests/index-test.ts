import { expect, test, type Page } from '@playwright/test';

const standardMixture =
	'/Test%20Mixture?gz=H4sIAFnxWGcAA43QTW6DMBAF4Lt4HUUG%2F3OO7qos3OCqVrGN8BgCEXevqeomEpGS1Ugzb77FuyKYe4Ma5OwF0mDQAZ2D64M3HiJq3q%2FIa7fd88G2ec7LRbkQhbMir1oNGjUvIwa%2BtA9dsUZIc4Io6fy5t27ZMXRpe6f4iLGQnNRSEVoruq6Hf3rSYIYC24Vg8w1y0Xu3BIvK1FGpuiJcVJgzgXlmT%2FdyQf04MMJwz1v5XK0wfmRACHzqqJV0T8TJGDD%2Bl4np4%2B1vm85DiFulTsdcJsvuaf0BprabO7cBAAA%3D';

function spiritRow(page: Page) {
	return page.getByTestId('mixture-ingredient-accordion-header').filter({ hasText: 'Spirit' });
}

test('index page has landing content', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByAltText('App Logo')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Get Started' })).toBeVisible();
});

for (const button of ['Get Started', 'Launch App']) {
	test(`${button} opens the last mixture, or a new one the first time`, async ({ page }) => {
		const name = page.getByPlaceholder('Name your mixture');
		await page.goto('/');
		await page.getByRole('button', { name: button }).click();
		// The first time, this waits a few seconds for sign-in if that can't be reached
		await expect(name).toBeVisible({ timeout: 10_000 });
		const url = page.url();

		await page.goto('/new');
		await expect(name).toBeVisible();
		await page.goto(url);
		await expect(name).toBeVisible();
		await page.goto('/');
		await page.getByRole('button', { name: button }).click();
		await expect(page).toHaveURL(url);
		await expect(name).toBeVisible();
	});
}

async function openTotals(page: Page) {
	const arrow = page.getByRole('button', { name: 'Details of Totals' });
	if ((await arrow.getAttribute('aria-expanded')) !== 'true') await arrow.click();
}

async function expectTotals(
	page: Page,
	expected: { volume: string; abv: string; brix: string; mass: string; cal: string },
) {
	const totals = await page.getByTestId('mixture-totals');
	await expect(totals.getByTestId('volume-detail').getByRole('textbox')).toHaveValue(
		expected.volume,
	);
	await expect(totals.getByTestId('abv-detail').getByRole('textbox')).toHaveValue(expected.abv);
	await expect(totals.getByTestId('brix-detail').getByRole('textbox')).toHaveValue(expected.brix);
	await openTotals(page);
	await expect(totals.getByTestId('mass-detail').getByRole('button')).toContainText(expected.mass);
	await expect(totals.getByTestId('cal-detail').getByRole('button')).toContainText(expected.cal);
}

test('mixture page has expected totals', async ({ page }) => {
	await page.goto(standardMixture);

	await expectTotals(page, {
		volume: '230',
		abv: '17.4',
		brix: '20.7',
		mass: '242',
		cal: '418',
	});
});

test('can edit spirit volume directly', async ({ page }) => {
	await page.goto(standardMixture);

	await page.getByRole('button', { name: 'Details of Spirit' }).click();
	await spiritRow(page).getByRole('textbox').first().click();
	await expect(spiritRow(page).getByRole('textbox').first()).toHaveValue('96.8');
	// wait for the input to be focused
	await page.waitForTimeout(10);
	await page.keyboard.type('200');
	await page.keyboard.press('Enter');
	// spirit volume should be updated
	await expect(spiritRow(page).getByRole('textbox').first()).toHaveValue('200');
	await expectTotals(page, {
		volume: '332',
		abv: '24.9',
		brix: '14.7',
		mass: '339',
		cal: '657',
	});
});

test('can edit spirit volume with arrows', async ({ page }) => {
	await page.goto(standardMixture);
	await openTotals(page); // First, because this takes the focus

	await page.getByRole('button', { name: 'Details of Spirit' }).click();
	await spiritRow(page).getByRole('textbox').first().click();
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('ArrowUp');
	await expectTotals(page, {
		volume: '235',
		abv: '17.9',
		brix: '20.3',
		mass: '246',
		cal: '429',
	});

	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await expectTotals(page, {
		volume: '230',
		abv: '17.4',
		brix: '20.7',
		mass: '242',
		cal: '418',
	});
});

test('can show share modal', async ({ page }) => {
	await page.goto(standardMixture);
	await page.getByRole('button', { name: 'Share' }).click();
	await expect(page.getByTestId('share-modal')).toBeVisible();
	await expect(page.getByTestId('share-modal').locator('#qr-code').getByRole('img')).toBeVisible();
	// click outside the modal to close it
	await page.mouse.click(100, 100);
	await expect(page.getByTestId('share-modal')).not.toBeVisible({ timeout: 1000 });
});

test('esc closes share modal', async ({ page }) => {
	await page.goto(standardMixture);
	await page.getByRole('button', { name: 'Share' }).click();
	await expect(page.getByTestId('share-modal')).toBeVisible();
	// click outside the modal to close it
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('share-modal')).not.toBeVisible({ timeout: 1000 });
});

test('can show files drawer', async ({ page }) => {
	await page.goto(standardMixture);
	await page.getByRole('button', { name: 'Mixtures' }).click();
	await expect(page.getByRole('heading', { name: 'Mixtures', exact: true })).toBeVisible();
	await expect(page.getByTestId('app-version')).toHaveText(
		/^Version \w+ \d+, 20\d\d.+\([0-9a-f]{7,}\)$/,
	);
	// click outside the drawer to close it
	await page.mouse.click(page.viewportSize()!.width - 100, 100);
	await expect(page.getByRole('heading', { name: 'Mixtures', exact: true })).not.toBeVisible();
});

test('can show files drawer and close with esc', async ({ page }) => {
	await page.goto(standardMixture);
	await page.getByRole('button', { name: 'Mixtures' }).click();
	await expect(page.getByRole('heading', { name: 'Mixtures', exact: true })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('heading', { name: 'Mixtures', exact: true })).not.toBeVisible({
		timeout: 1000,
	});
});

test('can add all available ingredients', async ({ page }) => {
	await page.goto('/new');
	const rows = page.getByTestId('mixture-ingredient-accordion-header');
	await expect(rows).toHaveCount(3);
	for (let left = 2; left >= 0; left--) {
		await page
			.getByRole('button', { name: /^Details of (?!Totals)/ })
			.first()
			.click();
		await page.getByTestId('remove-button').first().click();
		await expect(rows).toHaveCount(left);
	}
	await expect(page.getByText('No ingredients yet')).toBeVisible();

	const choices = ['Spirit', 'Sweetener', 'Syrup', 'Water', 'Citrus juice', 'Salt', 'Acid'];
	for (const [i, choice] of choices.entries()) {
		await page.getByRole('button', { name: 'Add', exact: true }).click();
		const menu = page.getByRole('dialog', { name: 'Add an ingredient' });
		await menu.getByText(choice, { exact: true }).click();
		await expect(rows, `${choice} was added`).toHaveCount(i + 1);
		await expect(menu).toHaveCount(0);
	}

	// make sure we can show details on all items
	const arrows = await page.getByRole('button', { name: /^Details of (?!Totals)/ }).all();
	expect(arrows).toHaveLength(choices.length);
	for (const [i, arrow] of arrows.entries()) {
		await arrow.click();
		await expect(page.getByTestId('mixture-ingredient-accordion-details')).toHaveCount(i + 1);
	}
});

test('can open a copy of a mixture and edits are isolated', async ({ page }) => {
	await page.goto(standardMixture);

	const mixtureNameInput = page.getByPlaceholder('Name your mixture');
	await expect(mixtureNameInput, 'initial name is correct').toHaveValue('Test Mixture');

	// Get initial storeId from URL and spirit volume
	const initialUrl = page.url();
	const initialStoreId = initialUrl.split('/').at(-2)!;
	await page.getByRole('button', { name: 'Details of Spirit' }).click();
	const spiritVolumeInput = spiritRow(page).getByRole('textbox').first();
	const initialSpiritVolume = await spiritVolumeInput.inputValue();

	// Click the "Open a copy" button
	await page.getByRole('button', { name: 'Mixtures' }).click();
	await page.getByRole('button', { name: 'More for Test Mixture' }).click();
	await page.getByRole('menuitem', { name: 'Make a copy' }).click();

	// Wait for navigation/update to complete, might need a more specific wait
	await page.waitForFunction(
		(expectedName) => {
			const el = document.querySelector('[placeholder="Name your mixture"]') as HTMLInputElement;
			return el && el.value === expectedName;
		},
		'Test Mixture Copy',
		{ timeout: 1000 },
	);

	// Verify new mixture name is "Test Mixture Copy"
	await expect(mixtureNameInput).toHaveValue('Test Mixture Copy');

	// Verify storeId has changed by checking the URL
	const copiedUrl = page.url();
	const copiedStoreId = copiedUrl.split('/').at(-2)!;
	expect(copiedStoreId, 'Store ID in URL should change for a copy').not.toBe(initialStoreId);

	// Verify spirit volume is the same in the copy initially
	await expect(spiritVolumeInput, 'Spirit volume should be identical in the new copy').toHaveValue(
		initialSpiritVolume,
	);

	// Edit the volume of the spirit in "Test Mixture Copy"
	await spiritVolumeInput.click();
	await spiritVolumeInput.fill('150');
	await spiritVolumeInput.press('Enter');
	await expect(spiritVolumeInput, 'Spirit volume in copy should be updated').toHaveValue('150');
	const copiedSpiritVolumeAfterEdit = await spiritVolumeInput.inputValue();

	// Use browser navigation to go back to "Test Mixture"
	await page.goBack();

	// Wait for navigation/update to complete
	await page.waitForFunction(
		(expectedName) => {
			const el = document.querySelector('[placeholder="Name your mixture"]') as HTMLInputElement;
			return el && el.value === expectedName;
		},
		'Test Mixture',
		{ timeout: 1000 },
	);

	// Verify we are back to the original mixture "Test Mixture"
	await expect(mixtureNameInput).toHaveValue('Test Mixture');

	// Verify storeId is the original one by checking the URL
	const currentUrlAfterBack = page.url();
	const currentStoreIdAfterBack = currentUrlAfterBack.split('/').at(-2)!;
	expect(
		currentStoreIdAfterBack,
		'Store ID in URL should revert to original after navigating back',
	).toBe(initialStoreId);

	// Verify spirit volume is the original volume (not affected by edit in copy)
	await expect(
		spiritVolumeInput,
		'Spirit volume in original should remain unchanged after editing copy',
	).toHaveValue(initialSpiritVolume);
	expect(
		await spiritVolumeInput.inputValue(),
		'Spirit volume in original should not be the copied+edited volume',
	).not.toBe(copiedSpiritVolumeAfterEdit);
});

test('the mixtures API finds its database and asks for sign-in', async ({ request }) => {
	// Without a database, this is a 500, because the API opens the database before it checks sign-in
	expect((await request.get('/api/mixtures')).status()).toBe(401);
});
