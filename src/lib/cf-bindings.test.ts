import type { D1Database } from '@cloudflare/workers-types/2023-07-01';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDB } from './cf-bindings.js';

// The default bindings only exist in Cloudflare's runtime, so tests/index-test.ts covers those.
describe('getDB', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('returns the D1 binding', () => {
		const db = { prepare: vi.fn() } as unknown as D1Database;
		expect(getDB({ MIXTURES_DB: db })).toBe(db);
	});

	it.each([
		['missing', undefined],
		['a string', 'not-a-db'],
		['not a D1 database', {}],
	])('throws a 500 when the binding is %s', (_, binding) => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(() => getDB({ MIXTURES_DB: binding as unknown as D1Database })).toThrow(
			expect.objectContaining({
				status: 500,
				body: expect.objectContaining({ message: 'Database not available' }),
			}),
		);
	});
});
