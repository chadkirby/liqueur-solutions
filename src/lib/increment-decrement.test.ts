import { describe, expect, it } from 'vitest';
import { decrement, increment } from './increment-decrement.js';
import { digitsForDisplay } from './utils.js';

describe.each([
	['a pH', { min: 0, max: 14 }, [0.1, 1, 3, 3.1, 7, 13.5]],
	['a percentage', { min: 0, max: 100 }, [0.1, 0.5, 3.1, 9.9, 26.7, 50, 99]],
	['an amount', undefined, [0.02, 0.5, 3, 9.99, 12.67, 99.9, 377, 5000]],
])('dragging %s', (_, minMax, values) => {
	const display = (value: number) => Number(value.toFixed(digitsForDisplay(value, minMax?.max)));

	it.each(values)('goes up and down from %d, and it shows', (value) => {
		expect(display(increment(value, minMax))).toBeGreaterThan(display(value));
		expect(display(decrement(value, minMax))).toBeLessThan(display(value));
	});

	it('goes all the way down to zero', () => {
		let value = values.at(-1)!;
		for (let steps = 0; value > 0 && steps < 2000; steps++) value = decrement(value, minMax);
		expect(value).toBe(0);
	});
});
