<script lang="ts">
	import { Accordion, Dialog } from 'bits-ui';
	import type { Snippet } from 'svelte';
	import { slide } from 'svelte/transition';
	import RemoveButton from './RemoveButton.svelte';
	import MixtureAccordion from './MixtureAccordion.svelte';
	import AddComponent from './nav/AddComponent.svelte';
	import Button from './ui-primitives/Button.svelte';
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import { serializeToUrl } from '#lib/url-serialization.js';
	import {
		isMixture,
		isSweetener,
		isWater,
		isCitrusMixture as _isCitrusMixture,
		isAcidSubstance as _isAcidSubstance,
		isSpirit,
		isSyrup,
		isSubstance,
	} from '#lib/mixture.js';
	import {
		defaultHeader,
		sweetenerHeader,
		simpleSyrupHeader,
		spiritHeader,
		citrusHeader,
		acidHeader,
		saltHeader,
	} from './IngredientHeaders.svelte';
	import {
		saltDetails,
		sweetenerDetails,
		defaultDetails,
		spiritDetails,
		syrupDetails,
		acidDetails,
		citrusDetails,
	} from './IngredientDetails.svelte';
	import type {
		InMemoryIngredient,
		InMemoryMixture,
		InMemorySubstance,
	} from '#lib/mixture-types.js';
	import Helper from './ui-primitives/Helper.svelte';
	import { ingredientTotals, mixtureTotals } from './MixtureTotals.svelte';
	import { isSaltId } from '#lib/ingredients/substances.js';

	let {
		mixtureStore,
		id: parentId,
		name: mixtureName,
	}: { mixtureStore: MixtureStore; id: string; name: string } = $props();

	let mixture = $derived(parentId ? mixtureStore.findMixture(parentId) : mixtureStore.mixture);

	const totalsRow = 'totals';
	// The ingredient ids whose details are open, and 'totals' for the substance table.
	// Add/Remove mode starts with everything closed, and leaving it reopens what was open before.
	let openRows = $state<string[]>([]);
	let openRowsInEditMode = $state<string[]>([]);

	// svelte-ignore state_referenced_locally
	let editMode = $state(mixture?.size === 0);
	function toggleEditMode() {
		editMode = !editMode;
		openRowsInEditMode = [];
	}

	function getOpenRows() {
		return editMode ? openRowsInEditMode : openRows;
	}
	function setOpenRows(rows: string[]) {
		if (editMode) openRowsInEditMode = rows;
		else openRows = rows;
	}

	/** Tapping anywhere on a row opens it, except on the fields and buttons in it. */
	function toggleRow(event: MouseEvent, id: string) {
		if ((event.target as Element).closest('button, input, select, a')) return;
		const rows = getOpenRows();
		setOpenRows(rows.includes(id) ? rows.filter((row) => row !== id) : [...rows, id]);
	}

	function closeRow(id: string) {
		openRows = openRows.filter((row) => row !== id);
		openRowsInEditMode = openRowsInEditMode.filter((row) => row !== id);
	}

	let editedSubmixture = $state({ id: '', name: '' });
	function closeSubmixture() {
		editedSubmixture = { id: '', name: '' };
	}
	let displayName = $derived(mixtureName || mixture?.describe() || 'never');

	function isSimpleSpirit(thing: InMemoryIngredient): thing is InMemoryMixture {
		return isSpirit(thing.item) && thing.item.size === 2 && thing.item.substances.length === 2;
	}

	function isSimpleSyrup(thing: InMemoryIngredient): thing is InMemoryMixture {
		// simple syrup is a mixture of sweetener and water
		return Boolean(
			isMixture(thing.item) &&
			isSyrup(thing.item) &&
			thing.item.size === 2 &&
			thing.item.substances.length === 2,
		);
	}

	function isAcidSubstance(thing: InMemoryIngredient): thing is InMemorySubstance {
		return isSubstance(thing.item) && _isAcidSubstance(thing.item);
	}
	function isCitrusMixture(thing: InMemoryIngredient): thing is InMemoryMixture {
		return isMixture(thing.item) && _isCitrusMixture(thing.item);
	}
	function isSaltIngredient(thing: InMemoryIngredient): thing is InMemorySubstance {
		return isSubstance(thing.item) && isSaltId(thing.item.substanceId);
	}
</script>

{#snippet row(id: string, name: string, header: Snippet, details: Snippet)}
	<Accordion.Item value={id} class="group">
		<!-- The arrow is the button that keyboards and screen readers use -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div
			class="relative flex cursor-pointer items-center border-x border-b border-gray-200 py-2 pl-1 pr-6 font-medium group-first:rounded-t-xl group-first:border-t hover:bg-gray-100 group-data-[state=open]:bg-gray-100 group-data-[state=open]:text-gray-900"
			onclick={(event) => toggleRow(event, id)}
		>
			{@render header()}
			<Accordion.Header level={2} class="absolute inset-y-0 right-0">
				<Accordion.Trigger
					aria-label={`Details of ${name}`}
					class="flex h-full w-7 items-center justify-center text-gray-800"
				>
					<svg
						class="h-3 w-3 group-data-[state=open]:rotate-180"
						aria-hidden="true"
						fill="none"
						viewBox="0 0 10 6"
					>
						<path
							stroke="currentColor"
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="m1 1 4 4 4-4"
						/>
					</svg>
				</Accordion.Trigger>
			</Accordion.Header>
		</div>
		<Accordion.Content forceMount>
			{#snippet child({ props, open })}
				{#if open}
					<div {...props} transition:slide>
						<div class="border-x border-b border-gray-200 p-2">
							{@render details()}
						</div>
					</div>
				{/if}
			{/snippet}
		</Accordion.Content>
	</Accordion.Item>
{/snippet}

<div>
	<div class="flex flex-row justify-start items-center gap-3 mb-1.5 no-print">
		<Button isActive={editMode} class="py-1 px-4 justify-start!" onclick={toggleEditMode}>
			<span class="text-xs font-normal text-primary-500 leading-3">Add/Remove</span>
		</Button>
		{#if parentId !== null}
			<Button
				class="py-1 px-1.5 justify-start! gap-1"
				onclick={() =>
					mixture && (window.location.href = serializeToUrl(mixtureName, mixture).toString())
				}
			>
				<span class="italic text-xs font-normal text-primary-500 leading-3">Open a copy</span>
			</Button>
		{/if}
	</div>

	{#if editMode}
		<div class="flex flex-col items-stretch mt-1">
			<AddComponent
				{mixtureStore}
				componentId={parentId}
				callback={(addedId) => {
					const newIngredient = mixture?.getIngredient(addedId);
					if (newIngredient && isMixture(newIngredient.item) && newIngredient.item.size === 0) {
						editedSubmixture = {
							id: addedId,
							name: newIngredient.name || newIngredient.item.describe(),
						};
					}
				}}
			/>
		</div>
	{/if}

	{#if mixture}
		{#snippet totalsHeader()}
			<div class="items-center w-full">
				<div class="text-sm pb-2 text-primary-600">Totals ({displayName})</div>
				<div
					class="flex flex-row flex-wrap mb-1 gap-x-0.5 sm:gap-x-1 gap-y-2"
					data-testid="mixture-totals"
				>
					{@render mixtureTotals(mixtureStore, mixture)}
				</div>
			</div>
		{/snippet}
		{#snippet substanceTable()}
			<table class={['totals-substance-map', 'w-full', 'text-primary-600']}>
				<thead>
					<tr class={['text-right', 'text-xs', 'sm:text-sm', 'font-semibold']}>
						<th class="text-left pl-2">Substance</th>
						<th>Mass</th>
						<th>Mass%</th>
						<th>Vol</th>
						<th class="pr-2">Vol%</th>
					</tr>
				</thead>
				<tbody>
					{#each mixture.makeSubstanceMap(true) as [substanceId, { mass, item }]}
						{@const volume = item.getVolume(mass)}
						{@const massPct = (mass / mixture.mass) * 100}
						{@const volumePct = (volume / mixture.volume) * 100}
						{@const tdClass = ['pt-2', 'text-right', 'font-mono', 'text-xs', 'sm:text-sm']}
						<tr class={['border-t-2', 'border-primary-200']}>
							<td class={['font-sans!', 'text-left!', 'pl-2', 'text-sm']}>{substanceId}</td>
							<td class={tdClass}>{mass.toFixed(1)}<span>g</span></td>
							{#if massPct >= 0.1}
								<td class={tdClass}>{massPct.toFixed(1)}<span>%</span></td>
							{:else}
								<td class={tdClass}>{(massPct * 10000).toFixed(0)}<span>ppm</span></td>
							{/if}
							<td class={tdClass}>{volume.toFixed(1)}<span>ml</span></td>
							{#if volumePct >= 0.1}
								<td class={[tdClass, 'pr-2']}>{volumePct.toFixed(1)}<span>%</span></td>
							{:else}
								<td class={[tdClass, 'pr-2']}>{(volumePct * 10000).toFixed(0)}<span>ppm</span></td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		{/snippet}

		<Accordion.Root
			type="multiple"
			bind:value={getOpenRows, setOpenRows}
			class="mt-1 w-full rounded-t-xl border border-gray-200 text-gray-500"
		>
			{#each mixture.eachIngredient() || [] as { ingredient, mass }, i (ingredient.id)}
				{@const id = ingredient.id}
				{@const ingredientVolume = mixture.getIngredientVolume(id)}
				{#snippet header()}
					<div
						class="relative pt-2.5 flex flex-row items-center gap-x-1.5 w-full"
						data-testid="mixture-ingredient-accordion-header"
					>
						<div class="absolute txt-xxs text-primary-500">{ingredient.item.describe()}</div>
						{#if editMode}
							<RemoveButton
								{mixtureStore}
								componentId={id}
								name={ingredient.name}
								onRemove={() => closeRow(id)}
							/>
						{/if}

						{#if isSweetener(ingredient.item)}
							{@render sweetenerHeader(mixtureStore, ingredient, mass)}
						{:else if isSimpleSpirit(ingredient)}
							{@render spiritHeader(
								mixtureStore,
								ingredient,
								ingredientVolume,
								mixture.getIngredientAbv(id),
							)}
						{:else if isSimpleSyrup(ingredient)}
							{@render simpleSyrupHeader(
								mixtureStore,
								ingredient,
								ingredientVolume,
								mixture.getIngredientBrix(id),
							)}
						{:else if isCitrusMixture(ingredient)}
							{@render citrusHeader(mixtureStore, ingredient, ingredientVolume)}
						{:else if isAcidSubstance(ingredient)}
							{@render acidHeader(mixtureStore, ingredient, mass)}
						{:else if isSaltIngredient(ingredient)}
							{@render saltHeader(mixtureStore, ingredient, mass)}
						{:else}
							{@render defaultHeader(mixtureStore, ingredient, ingredientVolume)}
						{/if}
					</div>
				{/snippet}
				{#snippet details()}
					<div
						class="flex flex-wrap relative ml-4 gap-1.5 sm:gap-2"
						data-testid="mixture-ingredient-accordion-details"
					>
						<span
							class={[
								'absolute',
								'w-4',
								'h-10',
								'-left-4',
								'-top-2',
								'border-l-2',
								'border-b-2',
								'border-solid',
								'border-primary-400',
							]}
						></span>
						{#if isSweetener(ingredient.item)}
							{@render sweetenerDetails(mixtureStore, ingredient, mass, ingredientVolume)}
						{:else if isWater(ingredient.item)}
							{@render defaultDetails(mixtureStore, ingredient, mass, ingredientVolume)}
						{:else if isSimpleSpirit(ingredient)}
							{@render spiritDetails(mixtureStore, ingredient, mass, ingredientVolume)}
						{:else if isSimpleSyrup(ingredient)}
							{@render syrupDetails(mixtureStore, ingredient, mass, ingredientVolume)}
						{:else if isCitrusMixture(ingredient)}
							{@render citrusDetails(mixtureStore, ingredient, mass)}
						{:else if isMixture(ingredient.item)}
							{@render ingredientTotals(
								mixtureStore,
								ingredient.item,
								parentId,
								'min-w-16 max-w-24',
							)}
						{:else if isAcidSubstance(ingredient)}
							{@render acidDetails(
								mixtureStore,
								ingredient as InMemorySubstance,
								mass,
								ingredientVolume,
							)}
						{:else if isSaltIngredient(ingredient)}
							{@render saltDetails(mixtureStore, ingredient, mass, ingredientVolume)}
						{:else}
							{@render defaultDetails(mixtureStore, ingredient, mass, ingredientVolume)}
						{/if}
						{#if isMixture(ingredient.item)}
							<div class="min-w-16 max-w-24">
								<!-- need a dummy helper to align the button with other items in totals -->
								<Helper>{'\u00A0'}</Helper>
								<Button
									onclick={() => {
										editedSubmixture = {
											id,
											name: ingredient.name || ingredient.item.describe(),
										};
									}}
									class="w-full"
								>
									<span class="text-primary-500">Edit</span>
								</Button>
							</div>
						{/if}
					</div>
				{/snippet}
				{@render row(id, ingredient.name || ingredient.item.describe(), header, details)}
			{/each}

			{@render row(totalsRow, 'Totals', totalsHeader, substanceTable)}
		</Accordion.Root>
	{/if}
</div>

<Dialog.Root bind:open={() => editedSubmixture.id !== '', (open) => !open && closeSubmixture()}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-40 bg-black/10" />
		<Dialog.Content
			onInteractOutside={(event) => event.preventDefault()}
			class="fixed inset-0 z-40 m-auto flex h-[90vh] w-[90vw] max-w-2xl flex-col bg-white outline-hidden"
		>
			<div class="flex gap-2 justify-between items-center p-2 border-b border-primary-100">
				<Dialog.Title class="text-sm font-semibold text-primary-600">
					Editing {editedSubmixture.name}
				</Dialog.Title>
				<Button onclick={closeSubmixture}>Done</Button>
			</div>
			<div class="p-2 flex-1 overflow-y-auto">
				<MixtureAccordion {mixtureStore} id={editedSubmixture.id} name={editedSubmixture.name} />
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

<style>
	/* Small label that appears above each accordion item */
	.txt-xxs {
		top: -7px;
		left: 2px;
		font-weight: 300;
		font-size: 0.65rem;
		line-height: 1rem;
	}

	table.totals-substance-map {
		td > span:last-child {
			/* style unit values */
			margin-left: 0.1rem;
		}
	}

	@media print {
		.no-print {
			display: none;
		}
	}
</style>
