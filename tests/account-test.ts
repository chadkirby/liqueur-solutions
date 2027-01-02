import { expect, test, type Page } from '@playwright/test';
import { savedData, saveInBrowser } from './saved-data.js';

const password = 'correct horse';
const newEmail = () => `${crypto.randomUUID()}@example.com`;
const star = (page: Page) => page.locator('button:has(#unsaved-star, #saved-star)');
const savedStar = (page: Page) => page.locator('#saved-star');

async function signUp(page: Page, email: string) {
	await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible();
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Create account' }).click();
}

const mixturesOnServer = (page: Page) =>
	page.evaluate(async () => {
		const response = await fetch('/api/mixtures');
		if (!response.ok) return 'not signed in';
		const mixtures: { name: string; starred: boolean }[] = await response.json();
		return mixtures.filter(({ starred }) => starred).map(({ name }) => name);
	});

const ingredientsOnServer = (page: Page, id: string) =>
	page.evaluate(async (id) => {
		const response = await fetch(`/api/ingredients/${id}`);
		return response.ok && (await response.json()).length > 0;
	}, id);

test('starring while signed out asks for an account, then keeps the mixture', async ({
	page,
	browser,
}) => {
	const email = newEmail();
	await page.goto('/new');
	const nameInput = page.getByPlaceholder('Name your mixture');
	await nameInput.fill('Worth keeping');
	await page.waitForTimeout(500); // The name is saved shortly after typing stops
	const mixtureUrl = page.url();
	await star(page).click();
	await expect(page.getByRole('heading', { name: 'Create an account to keep this' })).toBeVisible();
	await expect(page.getByText('“Worth keeping” will be saved')).toBeVisible();

	await signUp(page, email);
	await expect(page).toHaveURL(mixtureUrl);
	await expect(nameInput).toHaveValue('Worth keeping');
	await expect(savedStar(page)).toBeVisible();
	await expect.poll(() => mixturesOnServer(page)).toEqual(['Worth keeping']);
	await expect.poll(() => ingredientsOnServer(page, mixtureUrl.split('/').at(-2)!)).toBe(true);

	// It opens on another device
	const other = await (await browser.newContext()).newPage();
	await other.goto(`/sign-in?next=${new URL(mixtureUrl).pathname}`);
	await other.getByLabel('Email').fill(email);
	await other.getByLabel('Password').fill('wrong password');
	await other.getByRole('button', { name: 'Sign in' }).click();
	await expect(other.getByRole('alert')).toHaveText(
		'That email and password don’t match an account.',
	);
	await other.getByLabel('Password').fill(password);
	await other.getByRole('button', { name: 'Sign in' }).click();
	await expect(other.getByPlaceholder('Name your mixture')).toHaveValue('Worth keeping');
	await expect(savedStar(other)).toBeVisible();
	await other.context().close();
});

test('mixtures saved before signing up move into the account', async ({ page }) => {
	const [mixture] = savedData['signaldb-mixtures'];
	await saveInBrowser(page, {
		...savedData,
		'signaldb-mixtures': [{ ...mixture, starred: true }],
	});
	await page.goto('/sign-up?next=/profile');
	await signUp(page, newEmail());
	await expect.poll(() => mixturesOnServer(page)).toEqual(['Saved long ago']);
	await expect.poll(() => ingredientsOnServer(page, mixture.id)).toBe(true);
});

test('going to sign in some other way does not star the mixture', async ({ page }) => {
	await page.goto('/new');
	await star(page).click();
	await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible();
	await page.goBack();
	await expect(star(page)).toBeVisible(); // The sign-up page has a link to sign in too
	await page.getByRole('link', { name: 'Sign in' }).click();
	await page.getByRole('link', { name: 'Create an account' }).click();
	await signUp(page, newEmail());
	await expect(page.getByRole('link', { name: 'Your account' })).toBeVisible();
	await expect.poll(() => mixturesOnServer(page)).toEqual([]);
	await expect(savedStar(page)).toBeHidden();
});

test('a passkey is offered once, and signs in', async ({ page }) => {
	const devtools = await page.context().newCDPSession(page);
	await devtools.send('WebAuthn.enable');
	await devtools.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			automaticPresenceSimulation: true,
		},
	});
	const email = newEmail();
	await page.goto('/sign-up?next=/profile');
	await signUp(page, email);
	await page.getByRole('button', { name: 'Add a passkey' }).click();
	await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
	await expect(page.getByText(/, added /)).toBeVisible();

	await page.getByRole('button', { name: 'Sign out' }).click();
	await page.getByRole('link', { name: 'Sign in' }).click();
	await expect(page.getByText('You used your email and password last time.')).toBeVisible();
	await page.getByRole('button', { name: 'Use a passkey' }).click();
	await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();

	await page.getByRole('button', { name: 'Sign out' }).click();
	await page.getByRole('link', { name: 'Sign in' }).click();
	await expect(page.getByText('You used a passkey last time.')).toBeVisible();
});

test('the app still knows who is signed in without a connection', async ({ page }) => {
	await page.goto('/sign-up?next=/new');
	await signUp(page, newEmail());
	await expect(page.getByRole('link', { name: 'Your account' })).toBeVisible();
	await page.route('**/api/**', (route) => route.abort());
	await page.reload();
	await expect(page.getByRole('link', { name: 'Your account' })).toBeVisible();
	await star(page).click();
	await expect(savedStar(page)).toBeVisible();
});

test('deleting an account clears the mixtures from this device', async ({ page }) => {
	const email = newEmail();
	await page.goto('/sign-up?next=/new');
	await signUp(page, email);
	await star(page).click();
	await expect.poll(() => mixturesOnServer(page)).toHaveLength(1);
	await page.getByRole('link', { name: 'Your account' }).click();
	await page.getByRole('button', { name: 'Delete account' }).click();
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Delete my account and mixtures' }).click();
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
	const stored = await page.evaluate(async () =>
		(await indexedDB.databases()).filter(({ name }) => name?.includes('ingredient')),
	);
	expect(stored).toEqual([]);
	await page.goto('/sign-in');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('alert')).toBeVisible();
});
