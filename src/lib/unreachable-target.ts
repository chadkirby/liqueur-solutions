import type { Mixture } from './mixture.js';
import type { EditableProperty } from './mixture-types.js';

/** Thrown when a mixture can't be changed to a requested value. The message is for the user. */
export class UnreachableTargetError extends Error {
	override name = 'UnreachableTargetError';
}

function percent(value: number) {
	return `${Number(value.toFixed(1))}%`;
}

/**
 * Explain why a mixture can't reach a value.
 *
 * The solver only changes how much of each ingredient there is, so a mixture can never be stronger
 * (or sweeter) than its strongest ingredient, or weaker than its weakest.
 */
export function describeUnreachable(mixture: Mixture, key: EditableProperty, target: number) {
	const ids = mixture.ingredientIds;
	switch (key) {
		case 'abv': {
			const abvs = ids.map((id) => mixture.getIngredientAbv(id));
			const problem = `Can’t reach ${percent(target)} ABV`;
			const strongest = Math.max(...abvs);
			const weakest = Math.min(...abvs);
			if (target > strongest)
				return `${problem}. The strongest ingredient is ${percent(strongest)}.`;
			if (target < weakest) return `${problem}. The weakest ingredient is ${percent(weakest)}.`;
			return `${problem} with these ingredients.`;
		}
		case 'brix': {
			const sweetness = ids.map((id) => mixture.getIngredientBrix(id));
			const problem = `Can’t reach ${percent(target)} sweetness`;
			const sweetest = Math.max(...sweetness);
			const leastSweet = Math.min(...sweetness);
			if (target > sweetest) return `${problem}. The sweetest ingredient is ${percent(sweetest)}.`;
			if (target < leastSweet) {
				return `${problem}. The least sweet ingredient is ${percent(leastSweet)}.`;
			}
			return `${problem} with these ingredients.`;
		}
		case 'pH':
			return `Can’t reach pH ${Number(target.toFixed(1))} with these ingredients.`;
		case 'volume':
		case 'mass':
			return target > 0 ? `Can’t set the ${key} to that.` : `The ${key} has to be more than 0.`;
		default:
			key satisfies never;
			return 'Can’t reach that value.';
	}
}
