<!--
	The fields of an ingredient's row: how much of it there is, how strong it is, and which type.
	Every row has the same three columns, so that each kind of field is always in the same place.
-->
<script lang="ts">
	import { getIngredientKind, getIngredientLabel } from '#lib/ingredient-kind.js';
	import type { SubstanceComponent } from '#lib/ingredients/substance-component.js';
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import type { InMemoryIngredient } from '#lib/mixture-types.js';
	import type { Mixture } from '#lib/mixture.js';
	import AbvSpinner from './displays/AbvSpinner.svelte';
	import AcidDropdown from './displays/AcidDropdown.svelte';
	import BrixSpinner from './displays/BrixSpinner.svelte';
	import CitrusDropdown from './displays/CitrusDropdown.svelte';
	import MassSpinner from './displays/MassSpinner.svelte';
	import SaltDropdown from './displays/SaltDropdown.svelte';
	import SpiritDropdown from './displays/SpiritDropdown.svelte';
	import SweetenerDropdown from './displays/SweetenerDropdown.svelte';
	import VolumeSpinner from './displays/VolumeSpinner.svelte';

	interface Props {
		mixtureStore: MixtureStore;
		ingredient: InMemoryIngredient;
		/** The mixture that the ingredient is in */
		mixture: Mixture;
		/** Called to let someone type a name for the ingredient */
		onRename: () => void;
	}

	let { mixtureStore, ingredient, mixture, onRename }: Props = $props();

	let id = $derived(ingredient.id);
	let kind = $derived(getIngredientKind(ingredient));
	let label = $derived(getIngredientLabel(ingredient));
	let called = $derived(label.name || label.what);
	// Solids are weighed, and everything else is poured
	let isWeighed = $derived(kind === 'sweetener' || kind === 'acid' || kind === 'salt');
</script>

<!-- On a big screen, the fields stay close together instead of filling the row -->
<div
	class="grid max-w-2xl grid-cols-[minmax(70px,88fr)_minmax(102px,112fr)_minmax(0,134fr)] gap-x-1.5"
>
	<div class="min-w-0">
		{#if isWeighed}
			<MassSpinner
				{mixtureStore}
				mass={mixture.getIngredientMass(id)}
				ingredientId={id}
				label={`Mass of ${called}`}
			/>
		{:else}
			<VolumeSpinner
				{mixtureStore}
				volume={mixture.getIngredientVolume(id)}
				ingredientId={id}
				label={`Volume of ${called}`}
			/>
		{/if}
	</div>
	<div class="min-w-0">
		{#if kind === 'spirit'}
			<AbvSpinner
				{mixtureStore}
				abv={mixture.getIngredientAbv(id)}
				ingredientId={id}
				unitSuffix="% ABV"
				label={`ABV of ${called}`}
			/>
		{:else if kind === 'syrup'}
			<BrixSpinner
				{mixtureStore}
				brix={mixture.getIngredientBrix(id)}
				ingredientId={id}
				unitSuffix="% sweet"
				label={`Sweetness of ${called}`}
			/>
		{/if}
	</div>
	<div class="min-w-0">
		{#if kind === 'spirit'}
			<SpiritDropdown {mixtureStore} componentId={id} name={ingredient.name} onOther={onRename} />
		{:else if kind === 'sweetener' || kind === 'syrup'}
			<SweetenerDropdown {mixtureStore} componentId={id} />
		{:else if kind === 'citrus'}
			<CitrusDropdown {mixtureStore} componentId={id} />
		{:else if kind === 'acid'}
			<AcidDropdown
				{mixtureStore}
				componentId={id}
				component={ingredient.item as SubstanceComponent}
			/>
		{:else if kind === 'salt'}
			<SaltDropdown
				{mixtureStore}
				componentId={id}
				component={ingredient.item as SubstanceComponent}
			/>
		{/if}
	</div>
</div>
