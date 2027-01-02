import { isSaltId } from './ingredients/substances.js';
import type { InMemoryIngredient } from './mixture-types.js';
import {
	isAcidSubstance,
	isCitrusMixture,
	isMixture,
	isSpirit,
	isSubstance,
	isSweetener,
	isSyrup,
	isWater,
} from './mixture.js';

/** The kinds of ingredient that have their own fields and details */
export type IngredientKind =
	| 'sweetener'
	| 'water'
	| 'spirit'
	| 'syrup'
	| 'citrus'
	| 'mixture'
	| 'acid'
	| 'salt'
	| 'other';

export function getIngredientKind({ item }: InMemoryIngredient): IngredientKind {
	if (isSweetener(item)) return 'sweetener';
	if (isWater(item)) return 'water';
	if (isMixture(item)) {
		// A spirit is only alcohol and water, and a simple syrup is only a sweetener and water
		const isSimple = item.size === 2 && item.substances.length === 2;
		if (isSimple && isSpirit(item)) return 'spirit';
		if (isSimple && isSyrup(item)) return 'syrup';
		return isCitrusMixture(item) ? 'citrus' : 'mixture';
	}
	if (isSubstance(item)) {
		if (isSaltId(item.substanceId)) return 'salt';
		if (isAcidSubstance(item)) return 'acid';
	}
	return 'other';
}

/** The kinds of spirit to choose from. The choice is saved as the ingredient's name. */
export const spiritTypes = [
	'vodka',
	'gin',
	'rum',
	'whiskey',
	'tequila',
	'brandy',
] as const satisfies string[];

/** The spirit in the menu that a name stands for, if there is one */
export function getSpiritType(name: string) {
	return spiritTypes.find((type) => type === name.trim().toLowerCase());
}

/**
 * What to call an ingredient above its fields: what it is, and the name it was given if that says
 * something more.
 */
export function getIngredientLabel(ingredient: InMemoryIngredient): { what: string; name: string } {
	const kind = getIngredientKind(ingredient);
	const genericNames: Partial<Record<IngredientKind, string>> = {
		sweetener: 'Sweetener',
		acid: 'Acid',
		salt: 'Salt',
	};
	const what = genericNames[kind] ?? ingredient.item.describe();
	const name = ingredient.name.trim();
	const isShown =
		name.toLowerCase() === what.toLowerCase() ||
		(kind === 'citrus' && what.toLowerCase().includes(name.toLowerCase())) ||
		(kind === 'spirit' && getSpiritType(name));
	return { what, name: isShown ? '' : name };
}
