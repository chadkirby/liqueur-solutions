import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newSpirit } from '#lib/mixture-factories.js';
import { Mixture } from '#lib/mixture.js';
import { persistenceContext } from '#lib/persistence.js';
import { generateStorageId } from '#lib/storage-id.js';
import { load } from './+page.js';

// Keep everything in memory, because there is no IndexedDB here
vi.mock('#lib/storage.js', () => ({ openStorage: () => undefined, deleteStorage: vi.fn() }));

describe('loading the server copy of a mixture', () => {
	const id = generateStorageId();
	const timeout = vi.spyOn(AbortSignal, 'timeout');
	const fetch = vi.fn<typeof globalThis.fetch>();

	beforeEach(() => {
		vi.clearAllMocks();
		vi.spyOn(console, 'warn').mockImplementation(() => {});
	});

	it('returns what the server sends', async () => {
		const data = { storeId: id, serverMixture: null, serverIngredients: [], serverErrors: [] };
		fetch.mockResolvedValue(Response.json(data));
		expect(await load({ params: { id }, fetch })).toEqual(data);
		expect(fetch).toHaveBeenCalledWith(`/api/mixtures/${id}/with-ingredients`, expect.anything());
	});

	it.each([
		['the server fails', () => Promise.resolve(new Response('Down', { status: 503 }))],
		['there is no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
		['the server is too slow', () => Promise.reject(new DOMException('', 'TimeoutError'))],
	])('leaves the local copy in place when %s', async (_, respond) => {
		fetch.mockImplementation(respond);
		expect(await load({ params: { id }, fetch })).toMatchObject({
			storeId: id,
			serverMixture: null,
			serverIngredients: null,
		});
	});

	it('waits less when all of the mixture is stored here', async () => {
		fetch.mockImplementation(async () => Response.json({}));
		await load({ params: { id }, fetch });
		expect(timeout).toHaveBeenLastCalledWith(15000);

		const mixture = new Mixture();
		const item = newSpirit(500, 40);
		mixture.addIngredient({ name: 'rum', mass: item.mass, item });
		await persistenceContext.createMx({ id, name: 'Punch', mixture, starred: false });
		await load({ params: { id }, fetch });
		expect(timeout).toHaveBeenLastCalledWith(2000);

		await persistenceContext.getIngredientsCollection(id)!.removeMany({});
		await load({ params: { id }, fetch });
		expect(timeout).toHaveBeenLastCalledWith(15000);
	});
});
