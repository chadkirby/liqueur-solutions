import { Mixture } from '#lib/mixture.js';
import { persistenceContext } from '#lib/persistence.js';
import { isStorageId } from '#lib/storage-id.js';
import type { ServerLoadData } from './types.js';

const SLOW_NETWORK_MS = 2000;
const STALLED_NETWORK_MS = 15000;

/** Whether all of a mixture is in this browser. Its name can sync before its ingredients do. */
async function isStored(id: string) {
	if (!isStorageId(id)) return false;
	await persistenceContext.isReady(id);
	const mx = persistenceContext.mixtureFiles?.findOne({ id }, { reactive: false });
	if (!mx) return false;
	const ingredients = persistenceContext
		.getIngredientsCollection(id)!
		.find({}, { reactive: false })
		.fetch();
	try {
		return Mixture.deserialize(mx.rootIngredientId, ingredients).isValid;
	} catch {
		return false;
	}
}

/**
 * Get the server's copy of the mixture, if it can be reached. This isn't a server load function,
 * because SvelteKit shows an error page when it can't fetch the result of one.
 */
export async function load({
	params,
	fetch,
}: {
	params: { id: string };
	fetch: typeof globalThis.fetch;
}): Promise<ServerLoadData> {
	const stored = await isStored(params.id);
	try {
		const response = await fetch(
			`/api/mixtures/${encodeURIComponent(params.id)}/with-ingredients`,
			// A mixture that isn't in this browser can only come from the server, so wait longer for it
			{ signal: AbortSignal.timeout(stored ? SLOW_NETWORK_MS : STALLED_NETWORK_MS) },
		);
		if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
		return await response.json();
	} catch (error) {
		console.warn('Opening the local copy of the mixture:', params.id, error);
		return {
			storeId: params.id,
			serverMixture: null,
			serverIngredients: null,
			serverErrors: [`Failed to reach the server: ${error}`],
		};
	}
}
