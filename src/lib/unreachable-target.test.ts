import { beforeEach, describe, expect, it } from 'vitest';
import { SubstanceComponent } from './ingredients/substance-component.js';
import { newSpirit } from './mixture-factories.js';
import { MixtureStore } from './mixture-store.svelte.js';
import { UnreachableTargetError } from './unreachable-target.js';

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
});
