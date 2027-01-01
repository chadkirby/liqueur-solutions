import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import type { D1Database } from '@cloudflare/workers-types/2023-07-01';
export type * from '@cloudflare/workers-types/2023-07-01';

export function getDB(bindings: typeof env = env): D1Database {
	const db = bindings.MIXTURES_DB;
	if (!db || typeof db === 'string' || !('prepare' in db)) {
		console.error('Invalid D1 database binding:', db);
		throw error(500, 'Database not available');
	}
	return db;
}
