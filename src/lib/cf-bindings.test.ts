import { describe, expect, it, vi } from 'vitest';
import { getDB } from './cf-bindings.js';

describe('getDB', () => {
	it('returns the D1 binding', () => {
		const db = { prepare: vi.fn() } as any;
		expect(getDB({ MIXTURES_DB: db })).toBe(db);
	});

	it('throws a 500 when the binding is missing', () => {
		vi.spyOn(console, 'error').mockImplementationOnce(() => {});
		expect(() => getDB({})).toThrow(expect.objectContaining({ status: 500 }));
	});
});
