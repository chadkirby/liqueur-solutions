import { describe, expect, it } from 'vitest';
import { getIngredientKind, getIngredientLabel, getSpiritType } from './ingredient-kind.js';
import { makeCitrusId } from './ingredients/citrus-ids.js';
import { SubstanceComponent } from './ingredients/substance-component.js';
import type { InMemoryIngredientItem } from './mixture-types.js';
import { citrusFactory, newSpirit, newSyrup } from './mixture-factories.js';
import { Mixture } from './mixture.js';

const ingredient = (item: InMemoryIngredientItem, name = '') => ({
	id: makeCitrusId('lemon'),
	name,
	mass: 100,
	item,
});
const liqueur = () => {
	const mixture = new Mixture();
	mixture.addIngredient({ name: '', mass: 100, item: newSpirit(100, 40) });
	mixture.addIngredient({ name: '', mass: 50, item: SubstanceComponent.new('sucrose') });
	return mixture;
};

it.each([
	['spirit', newSpirit(100, 40)],
	['syrup', newSyrup(100, 50)],
	['citrus', citrusFactory.lemon(100)],
	['mixture', liqueur()],
	['mixture', new Mixture()],
	['water', SubstanceComponent.new('water')],
	['sweetener', SubstanceComponent.new('sucrose')],
	['acid', SubstanceComponent.new('citric-acid')],
	['salt', SubstanceComponent.new('sodium-citrate')],
	['other', SubstanceComponent.new('ethanol')],
] as const)('recognizes a %s', (kind, item) => {
	expect(getIngredientKind(ingredient(item))).toBe(kind);
});

it('finds the spirit in the menu whatever its capitals', () => {
	expect(getSpiritType('Vodka ')).toBe('vodka');
	expect(getSpiritType('')).toBeUndefined();
	expect(getSpiritType('Vodka from the freezer')).toBeUndefined();
});

describe('the label of an ingredient', () => {
	it.each([
		['a sweetener with no name', SubstanceComponent.new('sucrose'), '', 'Sweetener', ''],
		['a name that repeats what it is', newSpirit(100, 40), 'spirit', 'Spirit', ''],
		['a spirit from the menu', newSpirit(100, 40), 'gin', 'Spirit', ''],
		['a spirit with its own name', newSpirit(100, 40), 'Batch 12', 'Spirit', 'Batch 12'],
		['a citrus juice', citrusFactory.lemon(100), 'lemon juice', 'Lemon juice', ''],
	])('suits %s', (_, item, name, what, shownName) => {
		expect(getIngredientLabel(ingredient(item, name))).toEqual({ what, name: shownName });
	});
});
