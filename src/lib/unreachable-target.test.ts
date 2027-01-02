import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SubstanceComponent } from './ingredients/substance-component.js';
import { Mixture } from './mixture.js';
import { newSpirit, newSyrup } from './mixture-factories.js';
import { MixtureStore } from './mixture-store.svelte.js';
import {
	describeUnreachable,
	UnreachableTargetError,
	UnsolvableError,
} from './unreachable-target.js';

describe('unreachable totals', () => {
	let store: MixtureStore;
	let id: string;

	beforeEach(() => {
		store = new MixtureStore();
		const spirit = newSpirit(500, 40);
		store.addIngredientTo(null, { name: 'spirit', mass: spirit.mass, item: spirit });
		for (const [substance, mass] of [
			['water', 200],
			['sucrose', 80],
		] as const) {
			store.addIngredientTo(null, {
				name: substance,
				mass,
				item: SubstanceComponent.new(substance),
			});
		}
		id = store.mixture.id;
	});

	it('names the strongest ingredient when the ABV is above it', () => {
		const change = () => store.setAbv(id, 60);
		expect(change).toThrow(UnreachableTargetError);
		expect(change).toThrow('Can’t reach 60% ABV. The strongest ingredient is 40%.');
	});

	it('does not blame the strongest ingredient when the ABV is below it', () => {
		expect(() => store.setAbv(id, 39)).toThrow('Can’t reach 39% ABV with these ingredients.');
	});

	it('says that a volume has to be more than 0', () => {
		expect(() => store.setVolume(id, 0)).toThrow('The volume has to be more than 0.');
	});

	it('leaves the mixture and the undo history alone', () => {
		const { volume } = store.totals;
		store.setVolume(id, 1000);
		expect(() => store.setAbv(id, 60)).toThrow();
		expect(store.totals.volume).toBeCloseTo(1000, 0);
		store.undo();
		expect(store.totals.volume).toBeCloseTo(volume, 1);
	});

	it('still reaches an ABV that the ingredients allow', () => {
		expect(store.setAbv(id, 30)).toBeCloseTo(30, 1);
	});

	it('names the weakest ingredient when the ABV is below it', () => {
		const strong = new MixtureStore();
		for (const abv of [40, 60]) {
			const spirit = newSpirit(500, abv);
			strong.addIngredientTo(null, { name: `${abv}%`, mass: spirit.mass, item: spirit });
		}
		expect(() => strong.setAbv(strong.mixture.id, 10)).toThrow(
			'Can’t reach 10% ABV. The weakest ingredient is 40%.',
		);
	});

	it('names the sweetest ingredient, even if there is none of it', () => {
		const sugar = store.mixture.ingredientIds[2];
		store.setMass(sugar, 0);
		expect(describeUnreachable(store.mixture, 'brix', 101)).toBe(
			'Can’t reach 101% sweetness. The sweetest ingredient is 100%.',
		);
	});

	it('names the least sweet ingredient', () => {
		const syrups = new MixtureStore();
		for (const brix of [50, 66]) {
			const syrup = newSyrup(500, brix);
			syrups.addIngredientTo(null, { name: `${brix}%`, mass: syrup.mass, item: syrup });
		}
		expect(describeUnreachable(syrups.mixture, 'brix', 20)).toBe(
			'Can’t reach 20% sweetness. The least sweet ingredient is 50%.',
		);
	});

	it.each([
		['abv', 40, 'Can’t reach 40% ABV with these ingredients.'],
		['brix', 40, 'Can’t reach 40% sweetness with these ingredients.'],
		['pH', 2.345, 'Can’t reach pH 2.3 with these ingredients.'],
		['volume', 100, 'Can’t set the volume to that.'],
		['mass', 100, 'Can’t set the mass to that.'],
		['mass', 0, 'The mass has to be more than 0.'],
	] as const)('explains the %s of an empty mixture (%d)', (key, target, message) => {
		expect(describeUnreachable(new Mixture(), key, target)).toBe(message);
	});

	it('does not blame the ingredients for anything else that goes wrong', () => {
		const bug = new Error('a bug');
		vi.spyOn(Mixture.prototype, 'updateFrom').mockImplementationOnce(() => {
			throw bug;
		});
		expect(() => store.setAbv(id, 30)).toThrow(bug);
	});

	it('only accepts a total that is within half a unit, or 0.05 for pH', () => {
		const acid = SubstanceComponent.new('citric-acid');
		store.addIngredientTo(null, { name: 'acid', mass: 5, item: acid });
		const solveTo = (key: 'abv' | 'pH', reached: number) => {
			vi.spyOn(Mixture.prototype, key === 'abv' ? 'setAbv' : 'setPH').mockImplementationOnce(
				function (this: Mixture) {
					vi.spyOn(this, key, 'get').mockReturnValue(reached);
					return this;
				},
			);
			return () => store.solveTotal(key, key === 'abv' ? 30 : 3);
		};
		expect(solveTo('abv', 30.49)).not.toThrow();
		expect(solveTo('abv', 30.51)).toThrow(UnsolvableError);
		expect(solveTo('pH', 3.04)).not.toThrow();
		expect(solveTo('pH', 3.06)).toThrow(UnsolvableError);
	});

	it.each([2.5, 3, 3.5, 4])('still reaches a total pH of %d', (pH) => {
		store.addIngredientTo(null, {
			name: 'acid',
			mass: 5,
			item: SubstanceComponent.new('citric-acid'),
		});
		expect(store.setPH(id, pH)).toBeCloseTo(pH, 1);
	});
});
