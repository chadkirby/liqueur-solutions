import { digitsForDisplay } from './utils.js';

export type MinMax = { min?: number; max?: number };

/** Add a step that suits the size of the number, and that changes what is displayed. */
export function increment(value: number, { min = 0, max = Infinity }: MinMax = {}) {
	return clamp(value + findVisibleStep(value, max), min, max);
}

/** Subtract a step that suits the size of the number, and that changes what is displayed. */
export function decrement(value: number, { min = 0, max = Infinity }: MinMax = {}) {
	return clamp(value - findVisibleStep(value, max), min, max);
}

function findVisibleStep(value: number, max: number) {
	// how many digits are displayed (0, 1, or 2) corresponding to 100, 10.0, 1.00
	const smallestStep = Math.pow(10, -digitsForDisplay(value, max));
	return Math.max(findStep(value), smallestStep);
}

export function clamp(value: number, min: number, max: number) {
	return Math.min(Math.max(value, min), max);
}

/** return a power of 10 or 5 that close to 1% of the given value
 */
function findStep(value: number) {
	const step = Math.max(0.01, value * 0.01);
	const closest10 = Math.pow(10, Math.round(Math.log10(step)));
	if (step < 1) return closest10;
	const closest5 = Math.pow(5, Math.round(Math.log10(step)));
	const diff10 = Math.abs(closest10 - step);
	const diff5 = Math.abs(closest5 - step);
	return diff10 <= diff5 ? closest10 : closest5;
}
