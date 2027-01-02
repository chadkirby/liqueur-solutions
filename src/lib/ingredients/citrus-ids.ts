import { componentId } from '#lib/mixture.js';

export type IdPrefix = `(${string})`;
export type PrefixedId = `${IdPrefix}${string}`;

export function getIdPrefix(id: string): IdPrefix | null {
	// As short as possible, because the random part of an ID can have underscores too
	const match = id.match(/^__[-\w]+?__/i);
	return (match?.at(0) as IdPrefix) ?? null;
}

export const citrusJuiceNames = ['lemon', 'lime', 'orange', 'grapefruit'] as const;
export type CitrusJuiceName = (typeof citrusJuiceNames)[number];
export type CitrusJuiceIdPrefix = `__citrus-${CitrusJuiceName}__`;
export type CitrusJuiceId = `${CitrusJuiceIdPrefix}${string}`;

export function makeCitrusPrefix(name: CitrusJuiceName): CitrusJuiceIdPrefix {
	return `__citrus-${name}__`;
}

export function makeCitrusId(name: CitrusJuiceName): CitrusJuiceId {
	return `${makeCitrusPrefix(name)}${componentId()}`;
}

const citrusPrefixPattern = new RegExp(`^__citrus-(?:${citrusJuiceNames.join('|')})__`, 'i');

export function getCitrusPrefix(id: string): CitrusJuiceIdPrefix | null {
	const match = id.match(citrusPrefixPattern);
	return (match?.at(0) as CitrusJuiceIdPrefix) ?? null;
}

export class CitrusId {
	readonly citrusName: CitrusJuiceName;
	readonly id: string;
	constructor(name: CitrusJuiceName, id = componentId()) {
		this.citrusName = name;
		this.id = id;
	}

	toString(): CitrusJuiceId | string {
		return `${makeCitrusPrefix(this.citrusName)}${this.id}`;
	}
}

/**
 * Minerals (mostly potassium) in citrus juice neutralize part of its
 * citric acid. These are the moles of mineral charge per mole of citric
 * acid.
 *
 * They were calibrated so that the juices in mixture-factories have these
 * pH values:
 * - Lemon juice: pH 2.3
 * - Lime juice: pH 2.4
 * - Orange juice: pH 3.3
 * - Grapefruit juice: pH 3.3
 *
 * That works out to about 40-55 mmol of charge per liter of juice, which is
 * close to the potassium, calcium and magnesium in nutrition tables.
 */
const citrusMineralRatios: Record<CitrusJuiceIdPrefix, number> = {
	'__citrus-lemon__': 0.14,
	'__citrus-lime__': 0.18,
	'__citrus-orange__': 0.8,
	'__citrus-grapefruit__': 0.86,
};
export function getCitrusMineralRatio(id: string): number {
	const prefix = getCitrusPrefix(id);
	return prefix ? citrusMineralRatios[prefix] : 0;
}
