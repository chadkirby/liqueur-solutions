/**
 * Server-side endpoint for listing a user's files.
 */
import { error } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';
import { getDB, type D1Result } from '#lib/cf-bindings.js';
import { zFileDataV2 } from '#lib/data-format.js';

export const GET: RequestHandler = async ({ locals }) => {
	const d1 = getDB();
	const userId = locals.userId; // Populated by Clerk middleware

	if (!userId) {
		throw error(401, 'Unauthorized');
	}

	let results: D1Result<Record<string, unknown>>;
	try {
		const stmt = d1.prepare(`SELECT * FROM mixtures WHERE userid = ?`);
		results = await stmt.bind(userId).all();
	} catch (err) {
		console.error(`[Mixtures] Error processing list:`, err);
		throw error(500, 'Failed to list the mixtures');
	}
	const validMixtures = [];
	for (const row of results.results) {
		row.starred = Boolean(row.starred); // Ensure starred is a boolean
		// Remove userid field before validation since it's not part of the data model
		const { userid, ...dataWithoutUserId } = row;
		const parsed = zFileDataV2.safeParse(dataWithoutUserId);
		if (parsed.success) {
			validMixtures.push(parsed.data);
		} else {
			console.error(`[Mixtures] Invalid data for id: ${row.id}`, parsed.error.issues);
		}
	}
	if (results.results.length && !validMixtures.length) {
		throw error(400, 'None of the mixtures have valid data');
	}

	return Response.json(validMixtures);
};
