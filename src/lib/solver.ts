import { Mixture } from './mixture.js';
import { SubstanceComponent } from './ingredients/substance-component.js';
import type { InMemoryIngredientItem, SolverTarget } from './mixture-types.js';
import { calculateAbvProportions } from './ingredients/density.js';
import { getAcidBaseRole, type SubstanceId } from './ingredients/substances.js';
import { getAcidBaseMolarity } from './ph-solver.js';
import { UnsolvableError } from './unreachable-target.js';

/** How far a mixture is from one of its targets. Zero is on target. */
type Goal = (mixture: Mixture) => number;

/** The largest miss to accept, in percentage points of ABV or Brix, or in percent of the volume */
const TOLERANCE = 1e-4;

/**
 * One goal for each target, scaled so that a miss of 1 matters about as much in any of them.
 */
function getGoals(mixture: Mixture, targets: SolverTarget, keepAcidity: boolean): Goal[] {
	const goals: Goal[] = [
		(mx) => mx.abv - targets.abv,
		(mx) => mx.brix - targets.brix,
		(mx) => 100 * Math.log(mx.volume / targets.volume),
	];
	if (!keepAcidity) {
		goals.push((mx) => 10 * (mx.pH - targets.pH));
		return goals;
	}
	// The pH isn't supposed to change, so what we want is to keep the same amount of acid. Holding
	// the pH itself wouldn't do that: alcohol raises the pH of an acid, and in a buffered mixture
	// very different amounts of acid can have the same pH.
	const getAcidity = (mx: Mixture) => getAcidBaseMolarity(mx.volume, mx.substances);
	const acidity = getAcidity(mixture);
	if (acidity > 0) goals.push((mx) => 100 * Math.log(getAcidity(mx) / acidity));
	return goals;
}

function isSamePh(mixture: Mixture, targets: SolverTarget) {
	return isClose(targets.pH, mixture.pH, 1e-6);
}

function getSubstanceClass(substance: SubstanceComponent) {
	const { substanceId } = substance;
	if (substanceId === 'water' || substanceId === 'ethanol') return substanceId;
	if (substance.substance.sweetness > 0) return 'sweetener';
	return getAcidBaseRole(substanceId);
}

/** What an ingredient contributes to the targets, such as "ethanol,water" for a spirit */
function getContribution(item: InMemoryIngredientItem, keepAcidity: boolean) {
	const substances =
		item instanceof Mixture
			? [...item.makeSubstanceMap().values()].filter((x) => x.mass > 0).map((x) => x.item)
			: [item];
	const classes = new Set(substances.map(getSubstanceClass).filter((x) => x !== null));
	// When we're keeping the same acidity, anything that contains an acid or base (e.g. juice)
	// should only change along with the others that do, not because it also contains water or sugar.
	if (keepAcidity && (classes.has('acid') || classes.has('base'))) return 'acidity';
	return [...classes].sort().join();
}

/**
 * Group the ingredients that do the same job, such as two sweeteners, so that they can be scaled
 * together and keep their proportions. Leaves out ingredients that there are none of, and ones
 * that don't contribute to any target, such as table salt.
 *
 * Anything with an acid or base in it stays in one group when we're keeping the same acidity, even
 * if `share` is false. Trading juice or a salt for an acid would change the pH.
 */
function groupIngredients(mixture: Mixture, keepAcidity: boolean, share: boolean): string[][] {
	const groups = new Map<string, string[]>();
	for (const { ingredient, mass } of mixture.eachIngredient()) {
		const contribution = getContribution(ingredient.item, keepAcidity);
		if (!contribution || !mass) continue;
		const key = share || contribution === 'acidity' ? contribution : ingredient.id;
		groups.set(key, [...(groups.get(key) ?? []), ingredient.id]);
	}
	return [...groups.values()];
}

/**
 * Scale groups of ingredients until the mixture meets every goal, using Newton's method.
 *
 * Each step measures how every goal responds to a small change in each group, and then works out
 * the change that would meet all of the goals if those responses were constant. They almost are,
 * so it only takes a few steps. When there is more than one way to meet the goals, it takes the one
 * that scales the ingredients the least.
 *
 * It works with the logarithms of the scales, so that a mass can't become negative.
 *
 * @returns null if it can't meet the goals
 */
function scaleToGoals(start: Mixture, groups: string[][], goals: Goal[]): Mixture | null {
	if (groups.length === 0) return null;
	const maxSteps = 60;
	const maxStepSize = 1.5;
	const nudge = 1e-5;
	// Give up after this many steps in a row that don't get closer by at least 1%
	const maxStalledSteps = 8;
	const minProgress = 0.99;
	// Relative to the size of the responses. Keeps the equations solvable when goals overlap.
	const damping = 1e-9;
	// Mixtures treat anything below a microgram as none, and then it couldn't grow back
	const minMass = 1.001e-6;
	const minLogScales = groups.map((ids) =>
		Math.log(minMass / Math.min(...ids.map((id) => start.getIngredientMass(id)))),
	);

	const working = start.clone();
	const logScales = groups.map(() => 0);
	const setScale = (group: number, logScale: number) => {
		for (const id of groups[group]) {
			working.setIngredientMass(start.getIngredientMass(id) * Math.exp(logScale), id);
		}
	};

	let bestError = Infinity;
	let stepsSinceBest = 0;
	for (let step = 0; step < maxSteps; step++) {
		const misses = goals.map((goal) => goal(working));
		const error = Math.max(...misses.map(Math.abs));
		if (error < TOLERANCE) return working;
		if (!Number.isFinite(error)) return null;
		if (error < bestError * minProgress) {
			bestError = error;
			stepsSinceBest = 0;
		} else if (++stepsSinceBest >= maxStalledSteps) {
			return null;
		}

		// responses[goal][group]
		const responses: number[][] = goals.map(() => []);
		logScales.forEach((logScale, group) => {
			setScale(group, logScale + nudge);
			goals.forEach((goal, i) => {
				responses[i][group] = (goal(working) - misses[i]) / nudge;
			});
			setScale(group, logScale);
		});

		// The smallest change x with responses · x = -misses is responsesᵀ · y, where
		// (responses · responsesᵀ) · y = -misses
		const products = responses.map((a, i) =>
			responses.map((b, j) => dot(a, b) * (i === j ? 1 + damping : 1) + (i === j ? damping : 0)),
		);
		const weights = solveLinear(
			products,
			misses.map((miss) => -miss),
		);
		const changes = groups.map((_, group) =>
			dot(
				responses.map((response) => response[group]),
				weights,
			),
		);
		const limit = Math.min(1, maxStepSize / Math.max(...changes.map(Math.abs)));
		changes.forEach((change, group) => {
			logScales[group] = Math.max(minLogScales[group], logScales[group] + change * limit);
			setScale(group, logScales[group]);
		});
	}
	return null;
}

function dot(a: number[], b: number[]) {
	return a.reduce((sum, value, i) => sum + value * b[i], 0);
}

/** Solve matrix · x = values by Gaussian elimination. */
function solveLinear(matrix: number[][], values: number[]): number[] {
	const rows = matrix.map((row, i) => [...row, values[i]]);
	const size = rows.length;
	for (let col = 0; col < size; col++) {
		let pivot = col;
		for (let i = col + 1; i < size; i++) {
			if (Math.abs(rows[i][col]) > Math.abs(rows[pivot][col])) pivot = i;
		}
		[rows[col], rows[pivot]] = [rows[pivot], rows[col]];
		for (let i = 0; i < size; i++) {
			if (i === col) continue;
			const factor = rows[i][col] / rows[col][col];
			for (let j = col; j <= size; j++) rows[i][j] -= factor * rows[col][j];
		}
	}
	return rows.map((row, i) => row[size] / row[i]);
}

/**
 * Make a mixture with a similar mass of each group of ingredients, and much less of any acids and
 * bases, which is a good place to start from when the original amounts aren't. Ingredients in the
 * same group keep their proportions.
 */
function getNeutralStart(mixture: Mixture, groups: string[][]): Mixture {
	const neutral = mixture.clone();
	for (const ids of groups) {
		const masses = ids.map((id) => mixture.getIngredientMass(id));
		const total = masses.reduce((sum, mass) => sum + mass, 0);
		const isAcidic = ids.every((id) => {
			const item = mixture.getIngredient(id)?.item;
			return item instanceof SubstanceComponent && getAcidBaseRole(item.substanceId) !== null;
		});
		ids.forEach((id, i) => {
			neutral.setIngredientMass(((isAcidic ? 1 : 100) * masses[i]) / total, id);
		});
	}
	return neutral;
}

/**
 * Solve for the abv of a mixture that's just ethanol and water. There's an
 * exact answer for these, all the way from 0 to 100%. The general solver
 * can't get all the way to either end, because it only scales masses.
 *
 * @returns null if the mixture has any other ingredients
 */
function solveSpirit(mixture: Mixture, { abv, volume }: SolverTarget): Mixture | null {
	const working = mixture.clone();
	const ingredients = [...working.eachIngredient()].map(({ ingredient }) => ingredient);
	const find = (substanceId: SubstanceId) =>
		ingredients.find(
			({ item }) => item instanceof SubstanceComponent && item.substanceId === substanceId,
		);
	const ethanol = find('ethanol');
	const water = find('water');
	if (!ethanol || !water || ingredients.length !== 2) return null;

	const { ethanolMass, waterMass } = calculateAbvProportions(abv);
	working.setIngredientMass(ethanolMass, ethanol.id);
	working.setIngredientMass(waterMass, water.id);
	return working.setVolume(volume);
}

export function solver(mixture: Mixture, otargets: SolverTarget) {
	// Written so that NaN is rejected too
	if (!(otargets.abv >= 0 && otargets.abv <= 100)) {
		throw new UnsolvableError('Target ABV must be between 0 and 100');
	}
	if (!(otargets.brix >= 0 && otargets.brix <= 100)) {
		throw new UnsolvableError('Target Brix must be between 0 and 100');
	}
	if (!(otargets.pH >= 0 && otargets.pH <= 14)) {
		throw new UnsolvableError('Target pH must be between 0 and 14');
	}
	if (!(otargets.volume > 0 && otargets.volume < Infinity)) {
		throw new UnsolvableError('Target volume must be greater than 0');
	}

	const keepAcidity = isSamePh(mixture, otargets);
	if (otargets.brix === 0 && keepAcidity) {
		const spirit = solveSpirit(mixture, otargets);
		if (spirit) return spirit;
	}

	const goals = getGoals(mixture, otargets, keepAcidity);
	// Start from the right volume, so that ingredients that don't contribute to the targets keep
	// their concentration.
	const start = mixture.clone().setVolume(otargets.volume);
	const groups = groupIngredients(start, keepAcidity, true);
	const separate = groupIngredients(start, keepAcidity, false);
	const solution =
		scaleToGoals(start, groups, goals) ??
		// Scaling similar ingredients together may not be enough, e.g. with two spirits and no water
		(separate.length > groups.length ? scaleToGoals(start, separate, goals) : null) ??
		// It may have started too far away, e.g. with much more acid than anything else
		scaleToGoals(getNeutralStart(start, groups), groups, goals);
	if (!solution) throw new UnsolvableError('Failed to converge');
	return solution;
}

/**
 * Get the mass of a mixture that will result in the target volume
 * of the mixture.
 */
export function solveMassForVolume(mixture: Mixture, targetVolume: number, iteration = 0): number {
	if (targetVolume <= 0) {
		throw new UnsolvableError('Target volume must be greater than 0');
	}

	const working = mixture.clone();
	const delta = targetVolume - working.volume;
	if (Math.abs(delta) < 0.001) return working.mass;

	// Try simple mass scaling first, but make sure we have a mass to
	// scale
	if (isClose(working.mass, 0, 1e-6)) {
		working.setIngredientMass(1);
	}

	const factor = targetVolume / working.volume;
	working.setIngredientMass(working.mass * factor);

	// If we hit the target, we're done
	if (isClose(working.volume, targetVolume, 0.001)) return working.mass;

	// If we get here, simple scaling didn't work
	// This likely means we have ethanol + water interaction

	if (iteration < 10) {
		// If we're too small, we need to add more than the simple delta
		// If we're too large, we need to add less than the simple delta
		const adjustmentFactor = delta > 0 ? 1.1 : 0.9;
		return solveMassForVolume(working, targetVolume + delta * adjustmentFactor, iteration + 1);
	}
	return -1;
}

export function isClose(a: number, b: number, delta = 0.01) {
	return Math.abs(a - b) < delta;
}

export function seek(
	mixture: Mixture,
	options: {
		message?: string;
		maxIterations?: number;
		predicate(mx: Mixture): boolean;
		adjuster(mx: Mixture): Mixture;
		throwOnFail?: boolean;
	},
): Mixture {
	if (options.predicate(mixture)) {
		return mixture;
	}
	let iterations = options.maxIterations ?? 100;
	while (iterations-- > 0) {
		const next = options.adjuster(mixture);
		if (options.predicate(next)) {
			return next;
		}
		mixture = next;
	}
	if (options.throwOnFail) {
		throw new UnsolvableError(`Failed to converge: ${options.message}`);
	}
	return mixture;
}
