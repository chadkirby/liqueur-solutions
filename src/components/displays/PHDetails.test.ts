import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { SubstanceComponent } from '#lib/ingredients/substance-component.js';
import type { SubstanceId } from '#lib/ingredients/substances.js';
import { MixtureStore } from '#lib/mixture-store.svelte.js';
import PHDetails from './PHDetails.svelte';

function renderPh(...substances: [SubstanceId, number][]) {
	const mixtureStore = new MixtureStore();
	for (const [id, mass] of substances) {
		mixtureStore.addIngredientTo(null, { name: id, mass, item: SubstanceComponent.new(id) });
	}
	const { mixture } = mixtureStore;
	render(PHDetails, {
		mixtureStore,
		ingredientId: mixture.id,
		ingredientItem: mixture,
		mass: mixture.mass,
	});
	return mixtureStore;
}

describe('PHDetails', () => {
	it('is editable with an acid and no alcohol', () => {
		const store = renderPh(['water', 100], ['citric-acid', 1]);
		expect(screen.queryByRole('textbox')).not.toBeNull();

		const target = store.mixture.pH + 0.2;
		store.setPH(store.mixture.id, target);
		expect(store.mixture.pH).toBeCloseTo(target, 1);
	});

	it('is read-only with alcohol and no acid', () => {
		renderPh(['water', 60], ['ethanol', 40]);
		expect(screen.queryByRole('textbox')).toBeNull();
	});
});
