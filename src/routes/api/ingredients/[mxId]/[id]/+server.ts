import { error } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';
import { getDB } from '#lib/cf-bindings.js';
import { zIngredientItem } from '#lib/data-format.js';
import { getIngredient } from '#lib/api-utils.js';

export const GET: RequestHandler = async ({ params, locals }) => {
	const mxId = params.mxId;
	if (!mxId) {
		throw error(400, 'Missing mxId');
	}
	const ingdtId = params.id;
	if (!ingdtId) {
		throw error(400, 'Missing ingdtId');
	}
	const d1 = getDB();
	const userId = locals.userId; // Populated by Clerk middleware
	if (!userId) {
		throw error(401, 'Unauthorized');
	}
	const parsed = await getIngredient(d1, { userId, mxId, ingdtId });
	if (!parsed.success) {
		throw error(
			400,
			`Invalid data for id: ${ingdtId}` +
				(parsed.error.issues.length
					? `; Details: ${parsed.error.issues
							.map((issue) => `${issue.path.join('.')}: ${issue.message}`)
							.join(', ')}`
					: ''),
		);
	}
	return Response.json(parsed.data);
};

// update the ingredient with the given id
export const PUT: RequestHandler = async ({ params, request, locals }) => {
	const mxId = params.mxId;
	const ingdtId = params.id;
	if (!mxId || !ingdtId) {
		throw error(400, 'Missing mxId or ingdtId');
	}
	const d1 = getDB();
	const userId = locals.userId; // Populated by Clerk middleware

	if (!userId) {
		throw error(401, 'Unauthorized');
	}

	const rawData = await request.json();
	const parsedData = zIngredientItem.safeParse(rawData);
	if (!parsedData.success) {
		console.error(`[PUT] Invalid data for id: ${ingdtId}`, parsedData.error.issues);
		throw error(400, `Invalid data for id: ${ingdtId}`);
	}

	const stmt = d1.prepare(
		`INSERT OR REPLACE INTO ingredients (userid, mx_id, id, data)
			 VALUES (?, ?, ?, ?)`,
	);
	await stmt.bind(userId, mxId, ingdtId, JSON.stringify(parsedData.data)).run();
	return Response.json({ ok: true });
};

// delete the ingredient with the given id
export const DELETE: RequestHandler = async ({ params, locals }) => {
	const mxId = params.mxId;
	const ingdtId = params.id;
	if (!mxId || !ingdtId) {
		throw error(400, 'Missing mxId or ingdtId');
	}
	const d1 = getDB();
	const userId = locals.userId; // Populated by Clerk middleware

	if (!userId) {
		throw error(401, 'Unauthorized');
	}

	try {
		const stmt = d1.prepare('DELETE FROM ingredients WHERE userid = ? AND mx_id = ? AND id = ?');
		await stmt.bind(userId, mxId, ingdtId).run();
		return Response.json({ ok: true });
	} catch (err: any) {
		console.error(`[DELETE] Error processing ingredient:`, err.message, err);
		throw error(500, `Failed to process DELETE: ${err.message}`);
	}
};
