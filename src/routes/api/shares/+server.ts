/**
 * Server-side endpoint for making short links to copies of mixtures.
 */
import { error } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';
import { getDB } from '#lib/cf-bindings.js';
import { Mixture } from '#lib/mixture.js';
import { zShare, type Share } from '#lib/share.js';

/** Far more than any real mixture, which takes a few KB */
const MAX_LENGTH = 100_000;

// Leaves out letters that look like digits. Links end up in messages, where apps can leave out
// punctuation at the end.
const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz';
const ID_LENGTH = 10;

/** The same mixture from the same person always gets the same link. */
async function makeId(userId: string, data: string) {
	const bytes = new TextEncoder().encode(JSON.stringify([userId, data]));
	const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	return Array.from(hash.slice(0, ID_LENGTH), (byte) => ALPHABET[byte % ALPHABET.length]).join('');
}

function parseShare(text: string): Share | null {
	try {
		const share = zShare.parse(JSON.parse(text));
		return Mixture.deserialize(share.rootIngredientId, share.ingredients).isValid ? share : null;
	} catch {
		return null;
	}
}

export const POST: RequestHandler = async ({ request, locals }) => {
	const userId = locals.userId;
	if (!userId) throw error(401, 'Unauthorized');

	const text = await request.text();
	if (text.length > MAX_LENGTH) throw error(413, 'The mixture is too big');
	const share = parseShare(text);
	if (!share) throw error(400, 'Not a mixture');

	const data = JSON.stringify(share);
	const id = await makeId(userId, data);
	try {
		await getDB()
			.prepare('INSERT OR IGNORE INTO shares (id, userid, data, created) VALUES (?, ?, ?, ?)')
			.bind(id, userId, data, new Date().toISOString())
			.run();
	} catch (err) {
		console.error('[POST] Error saving a shared mixture:', err);
		throw error(500, 'Failed to make the link');
	}
	return Response.json({ id });
};
