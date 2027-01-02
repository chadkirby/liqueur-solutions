import { describe, it, expect, beforeEach } from 'vitest';
import { MixtureStore, loadingStoreId, type MixtureStoreData } from './mixture-store.svelte';
import { Mixture } from './mixture.js';
import { citrusFactory, newSpirit } from './mixture-factories.js';
import { SubstanceComponent } from './ingredients/substance-component.js';
import type { InMemoryIngredient, InMemoryMixture, MixtureAnalysis } from './mixture-types.js';

function standardSpirit(volume = 100, abv = 40, name = 'spirit') {
	const item = newSpirit(volume, abv);
	return {
		name,
		mass: item.mass,
		item,
	};
}

function ingredientList(
	data: MixtureStoreData | InMemoryMixture,
): ReadonlyArray<InMemoryIngredient> {
	return 'mixture' in data
		? Array.from(data.mixture.eachIngredient().map(({ ingredient }) => ingredient))
		: 'eachIngredient' in data.item
			? Array.from(data.item.eachIngredient().map(({ ingredient }) => ingredient))
			: [];
}

describe('Mixture Store', () => {
	it('should initialize with default values', () => {
		const store = new MixtureStore();

		const state = store.snapshot();
		expect(state.name).toBe('');
		expect(state.storeId).toBe(loadingStoreId);
		expect(state.mixture).toBeDefined();
		expect(state.totals).toBeDefined();
	});

	it('should get the current state and mixture', () => {
		const store = new MixtureStore();
		const state = store.snapshot();
		expect(store.mixture).toEqual(state.mixture);
		expect(store.storeId).toBe(loadingStoreId);
		expect(store.name).toBe('');
	});

	it('should add and remove components', () => {
		const store = new MixtureStore();
		// Add a spirit component
		const spiritId = store.addIngredientTo(null, standardSpirit());

		let state = store.snapshot();
		expect(state.mixture.size).toBe(1);

		// Add water to the spirit mixture
		const waterId = store.addIngredientTo(spiritId, {
			name: 'water',
			mass: 100,
			item: SubstanceComponent.new('water'),
		});

		state = store.snapshot();
		const spirit = state.mixture.getIngredient(spiritId)!;
		expect(spirit.item instanceof Mixture).toBe(true);
		if (!(spirit.item instanceof Mixture)) {
			throw new Error('Expected spirit component to be a mixture');
		}

		expect(spirit.item.size).toBe(3);
		expect((spirit.item.getIngredient(waterId)!.item as SubstanceComponent).substanceId).toBe(
			'water',
		);
		// Remove the water component
		store.removeIngredient(waterId);

		state = store.snapshot();
		expect((state.mixture.getIngredient(spiritId)!.item as Mixture).size).toBe(2);
	});

	it.each([0, 1, 50, 95, 97, 99, 99.9, 100])('can set a spirit to %f%% abv and back', (abv) => {
		const store = new MixtureStore();
		const id = store.addIngredientTo(null, standardSpirit());
		const originalAbv = store.get('abv', id);
		const originalVolume = store.get('volume', id);

		store.setAbv(id, abv);
		expect(store.get('abv', id)).toBeCloseTo(abv, 1);
		expect(store.mixture.abv).toBeCloseTo(abv, 1);
		expect(store.get('volume', id)).toBeCloseTo(originalVolume, 1);

		store.setAbv(id, originalAbv);
		expect(store.get('abv', id)).toBeCloseTo(originalAbv, 1);
		expect(store.get('volume', id)).toBeCloseTo(originalVolume, 1);
	});

	it('should handle volume changes', () => {
		const store = new MixtureStore();

		// Add a water component
		store.addIngredientTo(null, {
			name: 'water',
			mass: 100,
			item: SubstanceComponent.new('water'),
		});

		const state = store.snapshot();
		const waterId = ingredientList(state)[0].id;

		// Get initial volume
		expect(store.get('volume', waterId)).toBe(100);

		// Set valid volume
		store.setVolume(waterId, 200);
		expect(store.get('volume', waterId)).toBe(200);

		try {
			// Set invalid volume (negative)
			store.setVolume(waterId, -50);
		} catch (error) {
			expect(error).toBeDefined();
		}
		expect(store.get('volume', waterId)).toBe(200);
	});

	it('should handle ABV changes', () => {
		const store = new MixtureStore();

		// Add a spirit mixture
		store.addIngredientTo(null, standardSpirit());
		// add a water component
		store.addIngredientTo(null, {
			name: 'water',
			mass: 100,
			item: SubstanceComponent.new('water'),
		});

		const mx = store.mixture;

		// Set ABV
		store.setAbv(mx.id, 30);
		expect(store.snapshot().mixture.getAbv()).toBeCloseTo(30, 0.01);

		// Set invalid ABV (over 100)
		try {
			store.setAbv(mx.id, 150);
		} catch (error) {
			expect(error).toBeDefined();
		}
		expect(store.get('abv')).toBeCloseTo(30, 0.01); // should be clamped to 100
	});

	it('should handle ingredient ABV changes', () => {
		const store = new MixtureStore();

		// Add a spirit mixture
		const spiritId = store.addIngredientTo(null, standardSpirit(100, 60));
		expect(store.mixture.getVolume(), 'initial volume').toBeCloseTo(100, 0.01);

		// Set ABV
		store.setAbv(spiritId, 20);
		expect(store.mixture.getAbv()).toBeCloseTo(20, 0.01);
		expect(store.mixture.getVolume(), 'volume after ABV change').toBeCloseTo(100, 0.01);

		// Set invalid ABV (over 100)
		try {
			store.setAbv(spiritId, 150);
		} catch (error) {
			expect(error).toBeDefined();
		}
		expect(store.get('abv')).toBeCloseTo(20, 0.01); // should be clamped to 100
	});

	it('should handle name changes', () => {
		const store = new MixtureStore();

		store.setName('New Mixture Name');
		expect(store.name).toBe('New Mixture Name');
		expect(store.snapshot().name).toBe('New Mixture Name');
	});

	it('should support undo/redo operations', () => {
		const store = new MixtureStore();

		// Initially no undo/redo available
		expect(store.undoCount).toBe(0);
		expect(store.redoCount).toBe(0);

		// Add a water component
		store.addIngredientTo(null, {
			name: 'water',
			mass: 100,
			item: SubstanceComponent.new('water'),
		});

		// @ts-expect-error undoRedo is private
		store.undoRedo._forceCommit();

		// Should have one undo available
		expect(store.undoCount).toBe(1);
		expect(store.redoCount).toBe(0);

		const state = store.snapshot();
		const waterId = ingredientList(state)[0].id;

		// Change volume
		store.setVolume(waterId, 200);
		// @ts-expect-error undoRedo is private
		store.undoRedo._forceCommit();
		expect(store.get('volume', waterId)).toBe(200);
		expect(store.undoCount).toBe(2);
		expect(store.redoCount).toBe(0);

		// Undo volume change
		store.undo();
		expect(store.get('volume', waterId)).toBe(100);
		expect(store.undoCount).toBe(1);
		expect(store.redoCount).toBe(1);

		// Redo volume change
		store.redo();
		expect(store.get('volume', waterId)).toBe(200);
		expect(store.undoCount).toBe(2);
		expect(store.redoCount).toBe(0);

		// Undo back to start
		store.undo();
		store.undo();
		expect(store.mixture.size).toBe(0);
		expect(store.undoCount).toBe(0);
		expect(store.redoCount).toBe(2);
	});

	it('should clear redo stack when new action is performed', () => {
		const store = new MixtureStore();

		// Add water
		store.addIngredientTo(null, {
			name: 'water',
			mass: 100,
			item: SubstanceComponent.new('water'),
		});

		const state = store.snapshot();
		const waterId = ingredientList(state)[0].id;

		// Change volume to 200
		store.setVolume(waterId, 200);

		// Undo volume change
		store.undo();
		expect(store.get('volume', waterId)).toBe(100);
		expect(store.redoCount).toBe(1);

		// Make a new change
		store.setVolume(waterId, 300);
		// @ts-expect-error undoRedo is private
		store.undoRedo._forceCommit();

		// Redo stack should be cleared
		expect(store.redoCount).toBe(0);
		expect(store.get('volume', waterId)).toBe(300);
	});

	it('should update sweetener type only for target ingredient', () => {
		const store = new MixtureStore();

		// Add first sweetener
		const sugar1Id = store.addIngredientTo(null, {
			name: 'sugar1',
			mass: 50,
			item: SubstanceComponent.new('sucrose'),
		});

		// Add second sweetener
		store.addIngredientTo(null, {
			name: 'sugar2',
			mass: 50,
			item: SubstanceComponent.new('sucrose'),
		});

		// Update first sweetener to fructose
		store.updateSweetenerType(sugar1Id, 'fructose');

		// Check first sweetener was updated
		expect(store.getSweetenerTypes(sugar1Id)).toEqual(['fructose']);

		// Get all ingredients
		const sugar2 = store.mixture.findIngredient((i) => 'name' in i && i.name === 'sugar2');
		expect(sugar2).toBeDefined();
		if (!sugar2) throw new Error('sugar2 not found');

		// Check second sweetener remained unchanged
		expect(store.getSweetenerTypes(sugar2.id)).toEqual(['sucrose']);
	});

	it('should update acid type only for target ingredient', () => {
		const store = new MixtureStore();

		// Add first acid
		const acid1Id = store.addIngredientTo(null, {
			name: 'citric',
			mass: 50,
			item: SubstanceComponent.new('citric-acid'),
		});

		// Add second acid
		store.addIngredientTo(null, {
			name: 'citric2',
			mass: 50,
			item: SubstanceComponent.new('citric-acid'),
		});

		// Update first acid to tartaric
		store.updateAcidType(acid1Id, 'tartaric-acid');

		// Check first acid was updated
		const acid1 = store.mixture.findIngredient((i) => i.id === acid1Id);
		expect(acid1).toBeDefined();
		if (!acid1) throw new Error('acid1 not found');
		expect((acid1.item as SubstanceComponent).substanceId).toBe('tartaric-acid');

		// Check second acid remained unchanged
		const acid2 = store.mixture.findIngredient((i) => 'name' in i && i.name === 'citric2');
		expect(acid2).toBeDefined();
		if (!acid2) throw new Error('acid2 not found');
		expect((acid2.item as SubstanceComponent).substanceId).toBe('citric-acid');
	});
});

describe('Mixture store solver', () => {
	let store: MixtureStore;
	let initialAnalysis: MixtureAnalysis;

	beforeEach(() => {
		store = new MixtureStore();
		store.addIngredientTo(null, standardSpirit(50, 100));
		store.addIngredientTo(null, {
			name: 'water',
			mass: 50,
			item: SubstanceComponent.new('water'),
		});
		store.addIngredientTo(null, {
			name: 'sugar',
			mass: 50,
			item: SubstanceComponent.new('sucrose'),
		});
		initialAnalysis = store.mixture.analyze(2);
	});

	it('should solve for volume', () => {
		// Act
		store.solveTotal('volume', 200);

		// Assert
		expect(store.get('volume')).toBeCloseTo(200, 0);
		expect(store.get('abv')).toBeCloseTo(initialAnalysis.abv, 1);
		expect(store.get('brix')).toBeCloseTo(initialAnalysis.brix, 1);
	});

	it('should solve for abv', () => {
		// Act
		store.solveTotal('abv', 50);

		// Assert
		expect(store.get('volume')).toBeCloseTo(initialAnalysis.volume, 1);
		expect(store.get('abv')).toBeCloseTo(50, 1);
		expect(store.get('brix')).toBeCloseTo(initialAnalysis.brix, 1);
	});

	it('should solve for brix', () => {
		// Act
		store.solveTotal('brix', 25);

		// Assert
		expect(store.get('volume')).toBeCloseTo(initialAnalysis.volume, 1);
		expect(store.get('abv')).toBeCloseTo(initialAnalysis.abv, 1);
		expect(store.get('brix')).toBeCloseTo(25, 1);
	});

	it('should throw an error for unable to solve', () => {
		// Act & Assert
		expect(() => store.solveTotal('abv', 200)).toThrowError();
	});
});

describe('dragging the totals', () => {
	// Ingredients of a grapefruit super juice, which has a low pH and little sugar
	function superJuice() {
		const masses = {
			water: 352.69,
			'citric-acid': 18.02,
			'sodium-citrate': 7.13,
			sucrose: 12.67,
		} as const;
		const store = new MixtureStore();
		for (const [id, mass] of Object.entries(masses)) {
			const item = SubstanceComponent.new(id as keyof typeof masses);
			store.addIngredientTo(null, { name: '', mass, item });
		}
		return store;
	}

	it.each([
		['pH', { min: 0, max: 14 }],
		['brix', { min: 0, max: 100 }],
	] as const)('lowers and raises the %s a step at a time', (key, minMax) => {
		const store = superJuice();
		const { id } = store.mixture;
		const start = store.mixture[key];
		for (let i = 1; i <= 5; i++) {
			store.decrement(key, id, minMax);
			expect(store.mixture[key]).toBeCloseTo(start - i * 0.1, 3);
		}
		for (let i = 4; i >= 0; i--) {
			store.increment(key, id, minMax);
			expect(store.mixture[key]).toBeCloseTo(start - i * 0.1, 3);
		}
	});
});

describe('an ingredient of a mixture inside a mixture', () => {
	it('can have its amount changed, and changed back', () => {
		const store = new MixtureStore();
		const innerId = store.addIngredientTo(null, {
			name: 'liqueur',
			mass: 0,
			item: new Mixture(),
		});
		const inner = (store.mixture.getIngredient(innerId)!.item as Mixture).id;
		const spiritId = store.addIngredientTo(inner, standardSpirit(100));
		expect(store.get('volume', spiritId)).toBeCloseTo(100, 1);

		store.increment('volume', spiritId);
		expect(store.get('volume', spiritId)).toBeGreaterThan(100);
		store.setVolume(spiritId, 250);
		expect(store.get('volume', spiritId)).toBeCloseTo(250, 1);
		store.undo();
		store.undo();
		expect(store.get('volume', spiritId)).toBeCloseTo(100, 1);
	});
});

describe('undoing changes that replace or remove an ingredient', () => {
	const describeAll = (store: MixtureStore) =>
		store.mixture.ingredientIds.map((id) => {
			const { name, item } = store.mixture.getIngredient(id)!;
			return [id, name, item.describe(), store.get('volume', id).toFixed(3)];
		});

	/** A store with lemon juice between two other ingredients */
	function newStore() {
		const store = new MixtureStore();
		store.addIngredientTo(null, standardSpirit());
		const item = citrusFactory.lemon(100);
		const juiceId = store.addIngredientTo(null, { name: 'my lemons', mass: item.mass, item });
		const waterId = store.addIngredientTo(null, {
			name: 'water',
			mass: 50,
			item: SubstanceComponent.new('water'),
		});
		return { store, juiceId, waterId };
	}

	it('undoes and redoes two changes of citrus type, with an edit in between', () => {
		const { store, juiceId } = newStore();
		const states = [describeAll(store)];
		store.updateCitrusType(juiceId, '__citrus-lime__');
		states.push(describeAll(store));
		store.setVolume(store.mixture.ingredientIds[1], 75);
		states.push(describeAll(store));
		store.updateCitrusType(store.mixture.ingredientIds[1], '__citrus-orange__');
		states.push(describeAll(store));
		expect(states.map((state) => state[1][1])).toEqual(['my lemons', 'lime', 'lime', 'orange']);
		expect(states[3][1][3]).toBe('75.000');

		for (let round = 0; round < 2; round++) {
			for (const state of states.slice(0, 3).toReversed()) {
				store.undo();
				expect(describeAll(store)).toEqual(state);
			}
			for (const state of states.slice(1)) {
				store.redo();
				expect(describeAll(store)).toEqual(state);
			}
		}
	});

	it('changes the citrus type in a mixture inside a mixture', () => {
		const store = new MixtureStore();
		const item = citrusFactory.lemon(100);
		const inner = new Mixture().addIngredient({ name: 'lemon', mass: item.mass, item });
		const innerId = store.addIngredientTo(null, { name: 'inner', mass: inner.mass, item: inner });
		const names = () =>
			[...store.findMixture(innerId)!.eachIngredient()].map(({ ingredient }) => ingredient.name);
		store.updateCitrusType(store.findMixture(innerId)!.ingredientIds[0], '__citrus-lime__');
		expect(names()).toEqual(['lime']);
		store.undo();
		expect(names()).toEqual(['lemon']);
	});

	it('undoes an edit from before an ingredient was removed', () => {
		const { store, juiceId, waterId } = newStore();
		const before = describeAll(store);
		store.setVolume(waterId, 80);
		store.removeIngredient(waterId);
		store.removeIngredient(juiceId);
		for (let i = 0; i < 3; i++) store.undo();
		expect(describeAll(store)).toEqual(before);
	});

	it('brings back an ingredient with no amount as it was', () => {
		const { store, waterId } = newStore();
		store.setMass(waterId, 0);
		const before = describeAll(store);
		store.removeIngredient(waterId);
		store.undo();
		expect(describeAll(store)).toEqual(before);
		expect(store.get('mass', waterId)).toBe(0);
	});

	it('restores an earlier version, and undoes and redoes that', () => {
		const { store, waterId } = newStore();
		const earlier = store.mixture.clone();
		const before = describeAll(store);
		store.setVolume(waterId, 80);
		const edited = describeAll(store);

		store.restoreMixture(earlier);
		expect(describeAll(store)).toEqual(before);
		store.undo();
		expect(describeAll(store)).toEqual(edited);
		store.redo();
		expect(describeAll(store)).toEqual(before);
		// Later edits don't change the version that was restored
		store.setVolume(waterId, 70);
		expect(earlier.getIngredientVolume(waterId)).not.toBeCloseTo(70);
	});

	it('has nothing to undo after restoring a version that is the same', () => {
		const { store } = newStore();
		const { undoCount } = store;
		store.restoreMixture(store.mixture.clone());
		expect(store.undoCount).toBe(undoCount);
	});
});
