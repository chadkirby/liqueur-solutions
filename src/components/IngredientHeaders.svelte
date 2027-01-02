<script lang="ts" module>
	import SweetenerDropdown from './displays/SweetenerDropdown.svelte';
	import TextInput from './ui-primitives/TextInput.svelte';
	import type {
		InMemoryIngredient,
		InMemoryMixture,
		InMemorySubstance,
	} from '#lib/mixture-types.js';
	import CitrusDropdown from './displays/CitrusDropdown.svelte';
	import AcidDropdown from './displays/AcidDropdown.svelte';
	import SaltDropdown from './displays/SaltDropdown.svelte';
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import Tooltip from './ui-primitives/Tooltip.svelte';
	import VolumeSpinner from './displays/VolumeSpinner.svelte';
	import AbvSpinner from './displays/AbvSpinner.svelte';
	import MassSpinner from './displays/MassSpinner.svelte';
	import BrixSpinner from './displays/BrixSpinner.svelte';

	export {
		defaultHeader,
		sweetenerHeader,
		simpleSyrupHeader,
		spiritHeader,
		citrusHeader,
		acidHeader,
		saltHeader,
	};
	// For the numeric spinner (leftmost)
	const numericBase = 'w-24 shrink-0'; // Fixed width for number + unit

	// For secondary inputs (dropdowns, ABV, etc)
	const secondaryInputBase = 'shrink-0';
</script>

{#snippet nameInput(mixtureStore: MixtureStore, ingredient: InMemoryIngredient)}
	<TextInput
		type="text"
		value={ingredient.name}
		placeholder={ingredient.item.describe()}
		class={[
			// allow the input to take remaining space while properly shrinking
			'min-w-0',
			'flex-1',
			'mr-2',
			'leading-[18px]',
			'focus:ring-2',
			'focus:border-blue-200',
			'focus:ring-blue-200',
		]}
		onclick={(e) => e.stopPropagation()}
		oninput={(e) => mixtureStore.updateComponentName(ingredient.id, e.currentTarget.value)}
	/>
{/snippet}

{#snippet defaultHeader(mixtureStore: MixtureStore, ingredient: InMemoryIngredient, volume: number)}
	<VolumeSpinner {mixtureStore} class={numericBase} {volume} ingredientId={ingredient.id} />

	{@render nameInput(mixtureStore, ingredient)}
{/snippet}

{#snippet sweetenerHeader(mixtureStore: MixtureStore, ingredient: InMemoryIngredient, mass: number)}
	<MassSpinner {mixtureStore} class={numericBase} {mass} ingredientId={ingredient.id} />
	<SweetenerDropdown
		{mixtureStore}
		componentId={ingredient.id}
		component={ingredient.item}
		class={secondaryInputBase}
		onclick={(e) => e.stopPropagation()}
	/>
	{@render nameInput(mixtureStore, ingredient)}
{/snippet}

{#snippet simpleSyrupHeader(
	mixtureStore: MixtureStore,
	ingredient: InMemoryIngredient,
	volume: number,
	brix: number,
)}
	<VolumeSpinner {mixtureStore} class={numericBase} {volume} ingredientId={ingredient.id} />

	<Tooltip text="Sweetness">
		{#snippet trigger(props)}
			<!-- The field inside takes the focus, not this wrapper -->
			<div {...props} tabindex={undefined} class={numericBase}>
				<BrixSpinner {mixtureStore} {brix} ingredientId={ingredient.id} />
			</div>
		{/snippet}
	</Tooltip>

	<SweetenerDropdown
		{mixtureStore}
		componentId={ingredient.id}
		component={ingredient.item}
		class={secondaryInputBase}
		onclick={(e) => e.stopPropagation()}
	/>
	{@render nameInput(mixtureStore, ingredient)}
{/snippet}

{#snippet spiritHeader(
	mixtureStore: MixtureStore,
	ingredient: InMemoryIngredient,
	volume: number,
	abv: number,
)}
	<VolumeSpinner {mixtureStore} class={numericBase} {volume} ingredientId={ingredient.id} />

	<Tooltip text="ABV">
		{#snippet trigger(props)}
			<!-- The field inside takes the focus, not this wrapper -->
			<div {...props} tabindex={undefined} class={numericBase}>
				<AbvSpinner {mixtureStore} {abv} ingredientId={ingredient.id} />
			</div>
		{/snippet}
	</Tooltip>
	{@render nameInput(mixtureStore, ingredient)}
{/snippet}

{#snippet citrusHeader(mixtureStore: MixtureStore, ingredient: InMemoryIngredient, volume: number)}
	<VolumeSpinner {mixtureStore} class={numericBase} {volume} ingredientId={ingredient.id} />
	<CitrusDropdown
		{mixtureStore}
		componentId={ingredient.id}
		component={ingredient.item}
		class={secondaryInputBase}
		onclick={(e) => e.stopPropagation()}
	/>
	{@render nameInput(mixtureStore, ingredient)}
{/snippet}

{#snippet acidHeader(mixtureStore: MixtureStore, ingredient: InMemorySubstance, mass: number)}
	<MassSpinner {mixtureStore} class={numericBase} {mass} ingredientId={ingredient.id} />
	<AcidDropdown
		{mixtureStore}
		componentId={ingredient.id}
		component={ingredient.item}
		class={secondaryInputBase}
		onclick={(e) => e.stopPropagation()}
	/>
	{@render nameInput(mixtureStore, ingredient)}
{/snippet}

{#snippet saltHeader(mixtureStore: MixtureStore, ingredient: InMemorySubstance, mass: number)}
	<MassSpinner {mixtureStore} class={numericBase} {mass} ingredientId={ingredient.id} />
	<SaltDropdown
		{mixtureStore}
		componentId={ingredient.id}
		component={ingredient.item}
		class={secondaryInputBase}
		onclick={(e) => e.stopPropagation()}
	/>
	{@render nameInput(mixtureStore, ingredient)}
{/snippet}
