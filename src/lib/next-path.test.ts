import { expect, it } from 'vitest';
import { nextPath } from './next-path.js';

const from = (next: string) =>
	nextPath(new URL(`https://liqueur-solutions.com/sign-in?next=${encodeURIComponent(next)}`));

it('goes back to a page of this site', () => {
	expect(from('/-aS74caGamuJVO7P/edit')).toBe('/-aS74caGamuJVO7P/edit');
	expect(from('/view?name=a')).toBe('/view?name=a');
});

it.each([
	'',
	'https://evil.example/',
	'//evil.example/',
	'/\\evil.example/',
	'/\t/evil.example/',
	'/..//evil.example/',
	'/sign-in',
	'/add-passkey?next=/new',
])('opens the last mixture instead of %j', (next) => {
	expect(from(next)).toBe('/mixtures/latest');
});
