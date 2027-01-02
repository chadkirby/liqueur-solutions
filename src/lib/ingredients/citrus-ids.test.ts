import { describe, it, expect } from 'vitest';
import {
	getIdPrefix,
	citrusJuiceNames,
	makeCitrusPrefix,
	makeCitrusId,
	getCitrusPrefix,
	CitrusId,
	getCitrusMineralRatio,
} from './citrus-ids';

describe('prefix handling', () => {
	it('should extract generic prefixes', () => {
		expect(getIdPrefix('__test__123')).toBe('__test__');
		expect(getIdPrefix('no-prefix')).toBeNull();
		// The random part can have underscores
		expect(getIdPrefix('__test___12')).toBe('__test__');
		expect(getIdPrefix('__test__1__2')).toBe('__test__');
	});

	it('should make valid citrus prefixes', () => {
		citrusJuiceNames.forEach((name) => {
			const prefix = makeCitrusPrefix(name);
			expect(prefix).toMatch(/^__citrus-\w+__$/);
			expect(prefix).toContain(name);
		});
	});

	it('should extract citrus prefixes', () => {
		expect(getCitrusPrefix('__citrus-lemon__123')).toBe('__citrus-lemon__');
		expect(getCitrusPrefix('__citrus-lime__abc')).toBe('__citrus-lime__');
		expect(getCitrusPrefix('__other__123')).toBeNull();
	});
});

describe('CitrusId class', () => {
	it('should generate valid citrus IDs', () => {
		const lemonId = new CitrusId('lemon');
		expect(lemonId.toString()).toMatch(/^__citrus-lemon__.+/);
		expect(lemonId.citrusName).toBe('lemon');
	});

	it('should accept custom IDs', () => {
		const customId = new CitrusId('orange', 'test123');
		expect(customId.toString()).toBe('__citrus-orange__test123');
	});
});

describe('makeCitrusId', () => {
	it('should generate unique IDs for each citrus type', () => {
		const ids = new Set(citrusJuiceNames.map((name) => makeCitrusId(name)));
		expect(ids.size).toBe(citrusJuiceNames.length);
	});
});

describe('citrus mineral ratios', () => {
	it('should return a ratio for each juice', () => {
		for (const name of citrusJuiceNames) {
			expect(getCitrusMineralRatio(`${makeCitrusPrefix(name)}123`), name).toBeGreaterThan(0);
		}
	});

	it('should return 0 for anything else', () => {
		expect(getCitrusMineralRatio('invalid')).toBe(0);
		expect(getCitrusMineralRatio('__other__123')).toBe(0);
	});
});
