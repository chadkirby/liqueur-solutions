/**
 * Server-side endpoint for the copy of a mixture that a short link opens. Anyone can open one.
 */
import { error } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';
import { getDB } from '#lib/cf-bindings.js';

export const GET: RequestHandler = async ({ params }) => {
	let data: string | null;
	try {
		data = await getDB()
			.prepare('SELECT data FROM shares WHERE id = ?')
			.bind(params.id)
			.first<string>('data');
	} catch (err) {
		console.error('[GET] Error reading a shared mixture:', err);
		throw error(500, 'Failed to read the mixture');
	}
	if (data === null) throw error(404, 'There is no such link');
	return new Response(data, { headers: { 'content-type': 'application/json' } });
};
