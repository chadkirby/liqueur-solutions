import { error } from '@sveltejs/kit';
import { expect, it, vi } from 'vitest';
import { GET } from './+server.js';

vi.mock('#lib/cf-bindings.js', () => ({
	getDB: () => {
		throw error(500, 'Database not available');
	},
}));

it('falls back to local data and says why when the database is unavailable', async () => {
	vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
	const response = await GET({ params: { id: 'abc' }, locals: { userId: 'user123' } });
	expect(await response.json()).toMatchObject({
		serverMixture: null,
		serverErrors: ['Failed to fetch mixture data: Database not available'],
	});
});

it('returns nothing when signed out', async () => {
	const response = await GET({ params: { id: 'abc' }, locals: {} });
	expect(await response.json()).toEqual({
		storeId: 'abc',
		serverMixture: null,
		serverIngredients: null,
		serverErrors: null,
	});
});
