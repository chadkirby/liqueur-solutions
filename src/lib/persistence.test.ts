import { afterEach, describe, expect, it, vi } from 'vitest';
import { newSpirit } from './mixture-factories.js';
import { Mixture } from './mixture.js';
import { persistenceContext } from './persistence.js';
import { generateStorageId } from './storage-id.js';
import { syncManager } from './sync-manager.js';

// Keep everything in memory, because there is no IndexedDB here
vi.mock('./storage.js', () => ({ openStorage: () => undefined, deleteStorage: vi.fn() }));

describe('getting all of a mixture', () => {
	vi.spyOn(syncManager, 'startAll').mockResolvedValue();
	vi.spyOn(syncManager, 'startSync').mockResolvedValue();
	vi.spyOn(syncManager, 'pauseAll').mockResolvedValue();
	const sync = vi.spyOn(syncManager, 'sync');

	afterEach(async () => {
		await persistenceContext.stopSync();
		sync.mockReset();
	});

	/** A mixture whose name has synced from another device, but not its ingredients */
	async function newUnopened() {
		const id = generateStorageId();
		const item = newSpirit(500, 40);
		const mixture = new Mixture().addIngredient({ name: 'rum', mass: item.mass, item });
		await persistenceContext.createMx({ id, name: 'Punch', mixture, starred: false });
		const collection = persistenceContext.getIngredientsCollection(id)!;
		const ingredients = collection.find({}, { reactive: false }).fetch();
		await collection.removeMany({});
		return { id, collection, ingredients };
	}

	it('gets the ingredients from the server when they are not here', async () => {
		const { id, collection, ingredients } = await newUnopened();
		sync.mockImplementation(async () => {
			for (const ingredient of ingredients) await collection.insert(ingredient);
		});
		await persistenceContext.startSync();
		const data = await persistenceContext.getExportData(id);
		expect(sync).toHaveBeenCalledExactlyOnceWith(`ingredients-${id}`);
		expect(data!.mx.name).toBe('Punch');
		expect(data!.ingredients).toHaveLength(ingredients.length);
	});

	it('fails when the server cannot be reached', async () => {
		const { id } = await newUnopened();
		sync.mockRejectedValue(new TypeError('Failed to fetch'));
		await persistenceContext.startSync();
		await expect(persistenceContext.getExportData(id)).rejects.toThrow('Failed to fetch');
	});

	it('does not look on the server when signed out', async () => {
		const { id } = await newUnopened();
		expect((await persistenceContext.getExportData(id))!.ingredients).toEqual([]);
		expect(sync).not.toHaveBeenCalled();
	});
});
