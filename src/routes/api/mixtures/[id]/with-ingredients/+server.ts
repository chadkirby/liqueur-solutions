import { error, isHttpError } from '@sveltejs/kit';
import { getDB } from '#lib/cf-bindings.js';
import { getMixture, getAllIngredients } from '#lib/api-utils.js';
import type { ServerLoadData } from '../../../../[id]/edit/types.js';

/**
 * The server's copy of a mixture, for the edit page. Everything is null when signed out.
 */
export const GET = async ({
	params,
	locals,
}: {
	params: { id: string };
	locals: { userId?: string };
}) => Response.json(await loadMixture(params, locals));

async function loadMixture(
	params: { id: string },
	locals: { userId?: string },
): Promise<ServerLoadData> {
	if (!params.id) {
		throw error(400, 'No mixture ID provided');
	}

	const storeId = params.id;

	// Early return if unauthenticated
	if (!locals.userId) {
		return {
			storeId,
			serverMixture: null,
			serverIngredients: null,
			serverErrors: null,
		};
	}

	try {
		const d1 = getDB();

		// Fetch mixture and ingredients in parallel
		const [mixtureResult, ingredientsResult] = await Promise.allSettled([
			getMixture(d1, { userId: locals.userId, mxId: storeId }),
			getAllIngredients(d1, { userId: locals.userId, mxId: storeId }),
		]);

		const serverMixture =
			mixtureResult.status === 'fulfilled' && mixtureResult.value.success
				? mixtureResult.value.data
				: null;

		const serverIngredients =
			ingredientsResult.status === 'fulfilled' ? ingredientsResult.value.ingredients : null;
		const serverErrors =
			ingredientsResult.status === 'fulfilled' ? ingredientsResult.value.errors : [];

		return {
			storeId,
			serverMixture,
			serverIngredients,
			serverErrors,
		};
	} catch (err) {
		console.warn('Failed to fetch server data for mixture:', storeId, err);
		const message = isHttpError(err) ? err.body.message : (err as Error).message;
		// Don't throw - gracefully degrade to client-only mode
		return {
			storeId,
			serverMixture: null,
			serverIngredients: null,
			serverErrors: [`Failed to fetch mixture data: ${message}`],
		};
	}
}
