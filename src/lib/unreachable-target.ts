import type { Mixture } from './mixture.js';
import type { EditableProperty } from './mixture-types.js';

/** Thrown when there is no way to reach a requested value, as opposed to a bug. */
export class UnsolvableError extends Error {
	override name = 'UnsolvableError';
}

/** Thrown when a mixture can't be changed to a requested value. The message is for the user. */
export class UnreachableTargetError extends Error {
	override name = 'UnreachableTargetError';
}

function percent(value: number) {
	return `${Number(value.toFixed(1))}%`;
}

/** Name the ingredient that a percentage can't go above or below, if that is what stops it. */
function describeRange(
	problem: string,
	target: number,
	percentages: number[],
	{ most, least }: { most: string; least: string },
) {
	const highest = Math.max(...percentages);
	const lowest = Math.min(...percentages);
	if (percentages.length && target > highest) {
		return `${problem}. The ${most} ingredient is ${percent(highest)}.`;
	}
	if (percentages.length && target < lowest) {
		return `${problem}. The ${least} ingredient is ${percent(lowest)}.`;
	}
	return `${problem} with these ingredients.`;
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
		case 'abv':
			return describeRange(
				`Can’t reach ${percent(target)} ABV`,
				target,
				ids.map((id) => mixture.getIngredientAbv(id)),
				{ most: 'strongest', least: 'weakest' },
			);
		case 'brix':
			return describeRange(
				`Can’t reach ${percent(target)} sweetness`,
				target,
				ids.map((id) => mixture.getIngredientBrix(id)),
				{ most: 'sweetest', least: 'least sweet' },
			);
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
