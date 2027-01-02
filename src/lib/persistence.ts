import { Mixture } from './mixture.js';
import { DefaultDataAdapter } from '@signaldb/core';
import { SchemaCollection } from '#lib/schema-collection.js';
import svelteReactivityAdapter from '@signaldb/svelte';
import {
	createFileDataV2,
	zFileDataV2,
	zIngredientItem,
	type FileDataV2,
	type UnifiedSerializationDataV2,
} from '#lib/data-format.js';
import { browser } from '$app/env';
import { deepEqual } from './deep-equal.js';
import { deleteStorage, openStorage, storedNames } from './storage.js';
import { syncManager } from './sync-manager.js';

function listen(collection: SchemaCollection<any, any>, name: string) {
	const events = ['added', 'changed', 'removed'] as const;
	events.forEach((event) => {
		collection.on(event, () => {
			console.log(`[${name}] ${event}`);
		});
	});
}

let isSyncing = false;

const TEMP_FILE_DAYS = 30;

function storedIn(databaseName: string) {
	return new DefaultDataAdapter({ storage: () => openStorage(databaseName) });
}

let lastWrite: Promise<unknown> = Promise.resolve();

/**
 * Run writes one after another. A write looks at what is stored before it changes it, so two that
 * overlap, such as the saves while a number is being dragged, could undo or duplicate each other.
 */
function inOrder<T>(write: () => Promise<T>): Promise<T> {
	const result = lastWrite.then(write);
	lastWrite = result.catch(() => {}); // The caller handles the error
	return result;
}

const collections: Map<string, SchemaCollection<any, any>> = new Map();

function getMixturesCollection(): SchemaCollection<typeof zFileDataV2, string> | null {
	if (!browser) return null; // Ensure this runs only in the browser
	const collectionId = 'mixtures';
	if (!collections.has(collectionId)) {
		const collection = new SchemaCollection(collectionId, storedIn(collectionId), {
			schema: zFileDataV2,
			reactivity: svelteReactivityAdapter,
		});
		syncManager.addCollection(collection, {
			name: collectionId,
			apiPath: '/api/mixtures',
		});
		listen(collection, collectionId);
		collections.set(collectionId, collection);
		if (isSyncing) syncManager.startSync(collectionId);
	}
	return collections.get('mixtures') ?? null;
}

function getIngredientsCollection(
	id: string,
): SchemaCollection<typeof zIngredientItem, string> | null {
	if (!browser) return null; // Ensure this runs only in the browser
	const collectionId = getIngredientsCollectionId(id);
	if (!collections.has(collectionId)) {
		const collection = new SchemaCollection(collectionId, storedIn(ingredientsIndexedDbName(id)), {
			schema: zIngredientItem,
			reactivity: svelteReactivityAdapter,
		});
		listen(collection, collectionId);
		collections.set(collectionId, collection);
		syncManager.addCollection(collection, {
			name: collectionId,
			apiPath: ingredientsEndpoint(id),
		});
		if (isSyncing) syncManager.startSync(collectionId);
	}
	return collections.get(collectionId) ?? null;
}

function getIngredientsCollectionId(id: string): string {
	return `ingredients-${id}`;
}
function ingredientsEndpoint(id: string) {
	return `/api/ingredients/${id}`;
}
function ingredientsIndexedDbName(id: string) {
	return `ingredient-db-${id}`;
}

async function closeIngredientsCollection(id: string) {
	const collectionId = getIngredientsCollectionId(id);
	const collection = collections.get(collectionId);
	if (!collection) return;
	collections.delete(collectionId);
	await syncManager.removeCollection(collectionId);
	await collection.dispose();
}

export const persistenceContext = {
	get mixtureFiles() {
		return getMixturesCollection();
	},
	getIngredientsCollection(mxId: string) {
		return getIngredientsCollection(mxId);
	},
	/**
	 * Resolves once storage has finished loading. Until then a collection looks empty, so wait for
	 * this before reading or writing. Pass a mixture ID to wait for that mixture's ingredients too.
	 */
	async isReady(mxId?: string) {
		if (!browser) return; // Ensure this runs only in the browser
		// Only open collections can be waited for, so open the ones the caller relies on.
		getMixturesCollection();
		if (mxId) getIngredientsCollection(mxId);
		await Promise.all([
			syncManager.isReady(),
			...Array.from(collections.values()).map((c) => c.ready()),
		]);
	},
	async startSync() {
		isSyncing = true;
		console.log('Starting sync for all collections');
		await syncManager.startAll();
		await syncManager.isReady();
	},
	/**
	 * Ingredients only sync while their mixture is open. Send the ones that never have, such as those
	 * made before signing up, or other devices get mixtures without ingredients.
	 */
	async sendUnsentIngredients() {
		if (!browser || !isSyncing) return;
		await persistenceContext.isReady();
		const stored = await storedNames();
		const mixtures = getMixturesCollection()!.find({}, { reactive: false }).fetch();
		for (const { id } of mixtures) {
			const collectionId = getIngredientsCollectionId(id);
			if (!stored.includes(ingredientsIndexedDbName(id))) continue;
			if (await syncManager.hasSynced(collectionId)) continue;
			getIngredientsCollection(id);
			await syncManager.sync(collectionId);
		}
	},
	async stopSync() {
		isSyncing = false;
		return await syncManager.pauseAll();
	},
	async dispose() {
		// Stop syncing and clear all collections
		isSyncing = false;
		await syncManager.dispose();
		await Promise.all(Array.from(collections.values()).map((collection) => collection.dispose()));
		collections.clear();
	},
	async getExportData(id: string): Promise<UnifiedSerializationDataV2 | null> {
		const mixturesCollection = getMixturesCollection();
		if (!mixturesCollection) return null; // browser
		const mx = mixturesCollection.findOne({ id }, { reactive: false });
		if (!mx) return null; // Not found
		const ingredientsCollection = getIngredientsCollection(id);
		if (!ingredientsCollection) return null; // No ingredients collection for this ID
		await persistenceContext.isReady(id);
		const fetchIngredients = () => ingredientsCollection.find({}, { reactive: false }).fetch();
		let ingredients = fetchIngredients();
		if (!ingredients.length && isSyncing) {
			// It was made on another device, and hasn't been opened on this one
			await syncManager.sync(getIngredientsCollectionId(id));
			ingredients = fetchIngredients();
		}
		return { mx, ingredients };
	},
	/**
	 * Save a mixture whose collections may not be open yet, such as a new or imported one.
	 */
	async createMx(
		item: { id: string; name: string; mixture: Mixture; starred: boolean },
		extras?: Partial<FileDataV2>,
	) {
		await persistenceContext.isReady(item.id);
		return persistenceContext.upsertMx(item, extras);
	},
	/**
	 * Save a mixture that is already open. Use createMx() unless isReady(item.id) has resolved.
	 */
	async upsertMx(
		item: { id: string; name: string; mixture: Mixture; starred: boolean },
		extras?: Partial<FileDataV2>,
	) {
		if (!browser) return;
		// Read the mixture now, because it may have changed by the time this write's turn comes.
		const data = createFileDataV2(item);
		const serialized = item.mixture.serialize();
		await inOrder(async () => {
			const mixturesCollection = getMixturesCollection()!;
			const ingredientsCollection = getIngredientsCollection(item.id)!;
			const existing = mixturesCollection.findOne({ id: item.id }, { reactive: false });
			// Only toggleStar() changes the star. The caller's copy may be from before it was toggled.
			if (existing) data.starred = existing.starred;
			if (!deepEqual(existing, data)) {
				await mixturesCollection.replaceOne(
					{ id: item.id },
					{ ...data, ...extras },
					{ upsert: true },
				);
			}

			const existingIngredients = ingredientsCollection.find({}, { reactive: false }).fetch();
			await ingredientsCollection.batch(async () => {
				await Promise.all([
					// Remove ingredients that are no longer in the mixture
					...existingIngredients
						.filter(({ id }) => !serialized.some((ingredient) => ingredient.id === id))
						.map(({ id }) => ingredientsCollection.removeOne({ id })),
					// Update existing ingredients and insert new ones
					...serialized.map((ingredient) =>
						ingredientsCollection.replaceOne(
							{ id: ingredient.id },
							{ ...ingredient },
							{ upsert: true },
						),
					),
				]);
			});
		});
		return data;
	},
	async removeMixture(id: string) {
		if (!browser) return false;
		await persistenceContext.isReady(id); // Otherwise there are no ingredients to remove yet
		const mixturesCollection = getMixturesCollection()!;
		const ingredientsCollection = getIngredientsCollection(id)!;
		const removed = await inOrder(async () => {
			if (!(await mixturesCollection.removeOne({ id }))) return false; // Not found
			await ingredientsCollection.removeMany({}); // Remove all ingredients for this mixture
			return true;
		});
		if (!removed) return false;
		try {
			if (isSyncing) await syncManager.sync(getIngredientsCollectionId(id)); // Ensure sync is done
		} finally {
			await closeIngredientsCollection(id);
		}
		return true;
	},
	/**
	 * Delete the mixtures that aren't starred and haven't been opened or edited in 30 days.
	 * @param getOpenId returns the ID of the mixture on screen, which is kept
	 */
	async removeTempFiles(getOpenId: () => string | undefined) {
		if (!browser) return;
		await persistenceContext.isReady();
		// A mixture may have been starred on another device since, so look there first. When signed
		// out we can't, so leave everything until the next sign-in.
		if (isSyncing) {
			await syncManager.sync('mixtures');
		} else if (await syncManager.hasSynced('mixtures')) {
			return;
		}
		const cutoff = new Date();
		cutoff.setDate(cutoff.getDate() - TEMP_FILE_DAYS);
		const isTemp = { starred: { $ne: true }, updated: { $lt: cutoff.toISOString() } };
		const mixturesCollection = getMixturesCollection()!;
		// Remove them together, so that the list is right at once however many there are
		const ids = await inOrder(async () => {
			const tempFiles = mixturesCollection.find(isTemp, { reactive: false }).fetch();
			const ids = tempFiles.map(({ id }) => id).filter((id) => id !== getOpenId());
			if (ids.length) await mixturesCollection.removeMany({ id: { $in: ids } });
			return ids;
		});
		await Promise.all(
			ids.map(async (id) => {
				await closeIngredientsCollection(id); // An open database can't be deleted
				await deleteStorage(ingredientsIndexedDbName(id));
			}),
		);
	},
	/** Delete every mixture from this browser. Reload the page afterwards. */
	async deleteEverything() {
		await persistenceContext.dispose(); // An open database can't be deleted
		await Promise.all((await storedNames()).map(deleteStorage));
	},
	async toggleStar(id: string) {
		const mixturesCollection = getMixturesCollection();
		if (!mixturesCollection) return; // browser
		await inOrder(async () => {
			const existing = mixturesCollection.findOne({ id }, { reactive: false });
			if (!existing) throw new Error('Mixture not found'); // Not found, can't toggle star
			console.log(`Toggling starred status for mixture ${id} to ${!existing.starred}`);
			await mixturesCollection.replaceOne({ id }, { ...existing, starred: !existing.starred });
		});
	},
} as const;
