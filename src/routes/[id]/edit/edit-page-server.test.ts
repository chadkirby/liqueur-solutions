import { error } from '@sveltejs/kit';
import { expect, it, vi } from 'vitest';
import { load } from './+page.server.js';

vi.mock('#lib/cf-bindings.js', () => ({
	getDB: () => {
		throw error(500, 'Database not available');
	},
}));

it('falls back to local data and says why when the database is unavailable', async () => {
	vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
	const result = await load({ params: { id: 'abc' }, locals: { userId: 'user123' } });
	expect(result).toMatchObject({
		serverMixture: null,
		serverErrors: ['Failed to fetch mixture data: Database not available'],
	});
});
