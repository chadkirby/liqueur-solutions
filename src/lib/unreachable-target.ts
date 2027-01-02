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

/** The totals that a change to ABV, sweetness or pH has to leave as they are, for the user */
function describeHeld(mixture: Mixture, key: 'abv' | 'brix' | 'pH') {
	const held: string[] = [];
	if (key !== 'abv' && mixture.canEdit('abv')) held.push(`${percent(mixture.abv)} ABV`);
	if (key !== 'brix' && mixture.canEdit('brix')) held.push(`${percent(mixture.brix)} sweetness`);
	if (key !== 'pH' && mixture.canEdit('pH')) held.push('the same acidity');
	if (held.length === 0) return '';
	return ` at ${held.join(' and ')}`;
}

/** The last limit we found, because dragging past it asks for the same one again and again */
let lastLimit: { id: string; limit: number | null } | undefined;

function getLimit(mixture: Mixture, key: 'abv' | 'brix' | 'pH', target: number): number | null {
	const id = JSON.stringify([key, target > mixture[key], mixture.serialize()]);
	if (lastLimit?.id !== id) lastLimit = { id, limit: findLimit(mixture, key, target) };
	return lastLimit.limit;
}

/**
 * Find how close a mixture can get to a value that it can't reach, by trying values in between.
 *
 * @returns a value that it can reach, rounded to one decimal place, or null if there isn't one
 */
function findLimit(mixture: Mixture, key: 'abv' | 'brix' | 'pH', target: number): number | null {
	const start = mixture[key];
	if (!mixture.canEdit(key) || !Number.isFinite(start)) return null;

	const canReach = (value: number) => {
		const working = mixture.clone();
		try {
			if (key === 'abv') working.setAbv(value);
			else if (key === 'brix') working.setBrix(value);
			else working.setPH(value);
			return working.isValid;
		} catch (cause) {
			if (cause instanceof UnsolvableError) return false;
			throw cause;
		}
	};

	let reachable = start;
	let unreachable = target;
	while (Math.abs(unreachable - reachable) > 0.01) {
		const middle = (reachable + unreachable) / 2;
		if (canReach(middle)) reachable = middle;
		else unreachable = middle;
	}
	// Round towards where we started, because the other way might be out of reach
	const round = target > start ? Math.floor : Math.ceil;
	return round(Number((reachable * 10).toFixed(6))) / 10;
}

function describeLimit(mixture: Mixture, key: 'abv' | 'brix' | 'pH', target: number) {
	const format = key === 'pH' ? (value: number) => value.toFixed(1) : percent;
	const limit = getLimit(mixture, key, target);
	// If they look the same, the limit would only be confusing
	if (limit === null || format(limit) === format(target)) return '';
	const isTooHigh = target > limit;
	if (key === 'pH') return ` The ${isTooHigh ? 'highest' : 'lowest'} is about ${format(limit)}.`;
	return ` The ${isTooHigh ? 'most' : 'least'} is about ${format(limit)}.`;
}

/** Say which ingredient a percentage can't go above or below, if that is what stops it. */
function describeRange(
	target: number,
	percentages: number[],
	{ most, least }: { most: string; least: string },
) {
	if (!percentages.length) return '';
	const highest = Math.max(...percentages);
	const lowest = Math.min(...percentages);
	if (target > highest) return ` The ${most} ingredient is ${percent(highest)}.`;
	if (target < lowest) return ` The ${least} ingredient is ${percent(lowest)}.`;
	return '';
}

/**
 * Explain why a mixture can't reach a value.
 *
 * The solver only changes how much of each ingredient there is, so a mixture can never be stronger
 * (or sweeter) than its strongest ingredient, or weaker than its weakest. It also keeps the other
 * totals as they are, which usually means that the limit is lower than that.
 */
export function describeUnreachable(mixture: Mixture, key: EditableProperty, target: number) {
	const ids = mixture.ingredientIds;
	const explain = (key: 'abv' | 'brix' | 'pH', problem: string, range = '') => {
		if (range) return `${problem}.${range}`;
		const held = describeHeld(mixture, key);
		return `${problem}${held || ' with these ingredients'}.${describeLimit(mixture, key, target)}`;
	};
	switch (key) {
		case 'abv':
			return explain(
				key,
				`Can’t reach ${percent(target)} ABV`,
				describeRange(
					target,
					ids.map((id) => mixture.getIngredientAbv(id)),
					{ most: 'strongest', least: 'weakest' },
				),
			);
		case 'brix':
			return explain(
				key,
				`Can’t reach ${percent(target)} sweetness`,
				describeRange(
					target,
					ids.map((id) => mixture.getIngredientBrix(id)),
					{ most: 'sweetest', least: 'least sweet' },
				),
			);
		case 'pH':
			return explain(key, `Can’t reach pH ${Number(target.toFixed(1))}`);
		case 'volume':
		case 'mass':
			return target > 0 ? `Can’t set the ${key} to that.` : `The ${key} has to be more than 0.`;
		default:
			key satisfies never;
			return 'Can’t reach that value.';
	}
}
