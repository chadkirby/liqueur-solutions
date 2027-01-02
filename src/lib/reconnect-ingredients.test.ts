import { describe, expect, it } from 'vitest';
import type { IngredientItemData } from './data-format.js';
import { citrusFactory, newSpirit, newSyrup } from './mixture-factories.js';
import { componentId, Mixture } from './mixture.js';
import { getIdPrefix } from './ingredients/citrus-ids.js';

const portion = (name: string, item: Mixture, scale = 1) => ({
	name,
	mass: item.mass * scale,
	item,
});

/** A mixture with a saved mixture in it that has these ingredients */
function punchWith(...parts: ReturnType<typeof portion>[]) {
	const saved = new Mixture();
	for (const part of parts) saved.addIngredient(part);
	return new Mixture()
		.addIngredient(portion('rum', newSpirit(500, 40)))
		.addIngredient(portion('saved', saved));
}

/** Store it the way the bug did, with new IDs for the mixtures inside the saved one */
function storeBroken(punch: Mixture): IngredientItemData[] {
	const rows = punch.serialize();
	const saved = [...punch.eachIngredient()][1].ingredient.item as Mixture;
	const inside = new Set(
		[...saved.eachIngredient()]
			.filter(({ ingredient }) => ingredient.item instanceof Mixture)
			.map(({ ingredient }) => ingredient.id),
	);
	return rows
		.map(({ id, item }) => ({
			id: inside.has(id) ? `${getIdPrefix(id) ?? ''}${componentId()}` : id,
			item,
		}))
		.toSorted((a, b) => (a.id < b.id ? -1 : 1)); // The browser stores them in this order
}

const reopen = (punch: Mixture) => Mixture.deserialize(punch.id, storeBroken(punch));

describe('opening a mixture whose ingredients lost their IDs', () => {
	it('puts back one spirit, even if its amount was changed', () => {
		const punch = punchWith(portion('gin', newSpirit(100, 47), 3));
		expect(reopen(punch).serialize()).toEqual(punch.serialize());
	});

	it('tells several apart by their mass and type of citrus', () => {
		const punch = punchWith(
			portion('gin', newSpirit(100, 47)),
			portion('syrup', newSyrup(50, 50)),
			portion('lemon', citrusFactory.lemon(30)),
			portion('lime', citrusFactory.lime(30), 2),
		);
		expect(reopen(punch).serialize()).toEqual(punch.serialize());
	});

	it('puts back two that are the same', () => {
		const punch = punchWith(
			portion('first', newSpirit(100, 40)),
			portion('second', newSpirit(100, 40)),
		);
		const reopened = reopen(punch);
		expect(reopened.describe()).toBe(punch.describe());
		expect(reopened.analyze(3)).toEqual(punch.analyze(3));
	});

	it('does not guess', () => {
		const punch = punchWith(
			portion('gin', newSpirit(100, 47), 2),
			portion('syrup', newSyrup(50, 50), 2),
		);
		expect(() => reopen(punch)).toThrow('not found in ingredientDb');
	});

	it('still fails when an ingredient is really gone', () => {
		const punch = punchWith(portion('gin', newSpirit(100, 47)));
		const rows = storeBroken(punch).filter(({ item }) => !('id' in item));
		expect(() => Mixture.deserialize(punch.id, rows)).toThrow('not found in ingredientDb');
	});
});
