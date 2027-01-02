import { persistenceContext } from '#lib/persistence.js';
import type { ServerLoadData } from './types.js';

const SLOW_NETWORK_MS = 2000;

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
	await persistenceContext.isReady();
	const local = persistenceContext.mixtureFiles?.findOne({ id: params.id }, { reactive: false });
	try {
		const response = await fetch(
			`/api/mixtures/${encodeURIComponent(params.id)}/with-ingredients`,
			// A mixture that isn't in this browser can only come from the server, so wait for it
			{ signal: local ? AbortSignal.timeout(SLOW_NETWORK_MS) : undefined },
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
