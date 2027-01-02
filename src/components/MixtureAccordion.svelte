<!-- A mixture's totals and ingredients. The ingredients that are mixtures can be edited inside it. -->
<script lang="ts">
	import { getIngredientKind, getIngredientLabel } from '#lib/ingredient-kind.js';
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import type {
		InMemoryIngredient,
		InMemoryMixture,
		InMemorySubstance,
	} from '#lib/mixture-types.js';
	import { isMixture, type Mixture } from '#lib/mixture.js';
	import { serializeToUrl } from '#lib/url-serialization.js';
	import { Accordion, Dialog } from 'bits-ui';
	import { PlusOutline } from 'flowbite-svelte-icons';
	import { tick, untrack } from 'svelte';
	import { slide } from 'svelte/transition';
	import AddSheet from './AddSheet.svelte';
	import {
		acidDetails,
		citrusDetails,
		defaultDetails,
		saltDetails,
		spiritDetails,
		sweetenerDetails,
		syrupDetails,
	} from './IngredientDetails.svelte';
	import IngredientFields from './IngredientFields.svelte';
	import MixtureAccordion from './MixtureAccordion.svelte';
	import { ingredientTotals } from './MixtureTotals.svelte';
	import RowArrow from './RowArrow.svelte';
	import TotalsBar from './TotalsBar.svelte';
	import TextInput from './ui-primitives/TextInput.svelte';

	interface Props {
		mixtureStore: MixtureStore;
		id: string;
		/** Whether the choice of ingredients to add is open */
		isAdding?: boolean;
		/** What the mixture is called, if it is inside another one */
		name?: string;
	}

	let {
		mixtureStore,
		id: mixtureId,
		isAdding = $bindable(false),
		name: mixtureName,
	}: Props = $props();

	let mixture = $derived(mixtureStore.findMixture(mixtureId));

	// The ingredient ids whose details are open
	let openRows = $state<string[]>([]);

	// Show what was added, because it goes at the end of the list, which is often off screen
	let list: HTMLElement | null = $state(null);
	let knownIds: string[] | undefined;
	$effect(() => {
		const ids = mixture?.ingredientIds ?? [];
		const added = ids.filter((id) => knownIds && !knownIds.includes(id));
		knownIds = ids;
		if (added.length !== 1) return;
		const row = untrack(() => list)?.children[ids.indexOf(added[0])];
		row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	});

	/** Tapping anywhere on a row opens it, except on the fields and buttons in it. */
	function toggleRow(event: MouseEvent, id: string) {
		if ((event.target as Element).closest('button, label, select')) return;
		openRows = openRows.includes(id) ? openRows.filter((row) => row !== id) : [...openRows, id];
	}

	/** Open an ingredient with its name ready to be typed over */
	async function rename(id: string) {
		if (!openRows.includes(id)) openRows = [...openRows, id];
		await tick();
		const input = document.getElementById(`name-${id}`) as HTMLInputElement | null;
		input?.focus();
		input?.select();
	}

	function remove(id: string) {
		openRows = openRows.filter((row) => row !== id);
		mixtureStore.removeIngredient(id);
	}

	// The ingredient that is open for editing, if it is a mixture itself
	let edited = $state({ id: '', name: '' });
	// The whole mixture as it was when editing started, to go back to
	let beforeEditing: Mixture | null = null;
	let isAddingToEdited = $state(false);
	function editContents(
		{ id, name, item }: InMemoryIngredient,
		before = mixtureStore.snapshot().mixture,
	) {
		if (!isMixture(item)) return;
		beforeEditing = before;
		edited = { id, name: name || item.describe() };
		// There is nothing else to do with an empty mixture
		isAddingToEdited = item.size === 0;
	}
	function stopEditing() {
		edited = { id: '', name: '' };
		isAddingToEdited = false;
	}

	/** Undo everything since the dialog opened. Undo brings it back. */
	function cancelEditing() {
		if (beforeEditing) mixtureStore.restoreMixture(beforeEditing);
		stopEditing();
	}

	function openCopyOfEdited() {
		const item = mixtureStore.findMixture(edited.id);
		if (item) window.location.href = serializeToUrl(edited.name, item).toString();
	}

	const buttonClass = 'flex-1 rounded-lg border border-primary-300 px-3 py-2 font-semibold';
</script>

{#snippet details(ingredient: InMemoryIngredient, mass: number, volume: number)}
	{@const kind = getIngredientKind(ingredient)}
	{#if kind === 'sweetener'}
		{@render sweetenerDetails(mixtureStore, ingredient, mass, volume)}
	{:else if kind === 'spirit'}
		{@render spiritDetails(mixtureStore, ingredient as InMemoryMixture, mass, volume)}
	{:else if kind === 'syrup'}
		{@render syrupDetails(mixtureStore, ingredient as InMemoryMixture, mass, volume)}
	{:else if kind === 'citrus'}
		{@render citrusDetails(mixtureStore, ingredient as InMemoryMixture, mass)}
	{:else if kind === 'acid'}
		{@render acidDetails(mixtureStore, ingredient as InMemorySubstance, mass, volume)}
	{:else if kind === 'salt'}
		{@render saltDetails(mixtureStore, ingredient as InMemorySubstance, mass, volume)}
	{:else if kind === 'mixture' && isMixture(ingredient.item)}
		{@render ingredientTotals(mixtureStore, ingredient.item)}
	{:else}
		{@render defaultDetails(mixtureStore, ingredient, mass, volume)}
	{/if}
{/snippet}

{#if mixture}
	<Accordion.Root
		bind:ref={list}
		type="multiple"
		bind:value={openRows}
		class="mt-2 border-t border-primary-200 text-primary-700"
	>
		{#each mixture.eachIngredient() as { ingredient, mass } (ingredient.id)}
			{@const id = ingredient.id}
			{@const { what, name } = getIngredientLabel(ingredient)}
			<Accordion.Item
				value={id}
				class="group scroll-mb-24 scroll-mt-28 border-b border-primary-200 bg-white"
			>
				<!-- The arrow is the button that keyboards and screen readers use -->
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div
					class="relative cursor-pointer pb-2 pl-2.5 pr-8 pt-1.5"
					data-testid="mixture-ingredient-accordion-header"
					onclick={(event) => toggleRow(event, id)}
				>
					<div class="mb-1 truncate text-[12.5px] leading-4">
						{#if name}
							<span class="font-semibold text-primary-900">{name}</span>
							<span class="ml-1 text-primary-500">{what}</span>
						{:else}
							<span class="font-medium">{what}</span>
						{/if}
					</div>
					<IngredientFields {mixtureStore} {ingredient} {mixture} onRename={() => rename(id)} />
					<Accordion.Header level={2} class="absolute inset-y-0 right-0">
						<Accordion.Trigger
							aria-label={`Details of ${name || what}`}
							class="flex h-full w-8 items-center justify-center"
						>
							<RowArrow />
						</Accordion.Trigger>
					</Accordion.Header>
				</div>
				<Accordion.Content forceMount>
					{#snippet child({ props, open })}
						{#if open}
							<div {...props} transition:slide={{ duration: 200 }}>
								<div
									class="border-t border-primary-200 bg-primary-100 p-2.5"
									data-testid="mixture-ingredient-accordion-details"
								>
									<label for={`name-${id}`} class="text-[12.5px] text-primary-600">Name</label>
									<TextInput
										id={`name-${id}`}
										value={ingredient.name}
										placeholder={ingredient.item.describe()}
										class="mb-2.5 mt-0.5 h-10 bg-white px-2.5 text-base"
										oninput={(e) => mixtureStore.updateComponentName(id, e.currentTarget.value)}
									/>
									<div
										class="grid grid-cols-3 gap-x-2 gap-y-2 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5"
									>
										{@render details(ingredient, mass, mixture.getIngredientVolume(id))}
									</div>
									<div class="mt-3 flex gap-2">
										{#if isMixture(ingredient.item)}
											<button
												type="button"
												class={[buttonClass, 'bg-white text-primary-800']}
												onclick={() => editContents(ingredient)}
											>
												Edit contents
											</button>
										{/if}
										<button
											type="button"
											aria-label={`Remove ${name || what}`}
											class={[buttonClass, 'bg-white text-red-700']}
											data-testid="remove-button"
											onclick={() => remove(id)}
										>
											Remove
										</button>
									</div>
								</div>
							</div>
						{/if}
					{/snippet}
				</Accordion.Content>
			</Accordion.Item>
		{:else}
			<p class="border-b border-primary-200 bg-white px-2.5 py-6 text-center">
				No ingredients yet.
			</p>
		{/each}
	</Accordion.Root>
{/if}

<AddSheet
	{mixtureStore}
	parentId={mixtureId}
	parentName={mixtureName}
	bind:open={isAdding}
	onAddEmpty={(id, before) => {
		const added = mixture?.getIngredient(id);
		if (added) editContents(added, before);
	}}
/>

<Dialog.Root bind:open={() => edited.id !== '', (open) => !open && stopEditing()}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-30 bg-primary-900/50" />
		<Dialog.Content
			onInteractOutside={(event) => event.preventDefault()}
			class="fixed inset-0 z-30 m-auto flex max-w-2xl flex-col bg-primary-50 outline-hidden sm:h-fit sm:max-h-[90vh] sm:min-h-96 sm:overflow-hidden sm:rounded-2xl"
		>
			{@const editedMixture = mixtureStore.findMixture(edited.id)}
			<div class="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5">
				<Dialog.Title class="truncate text-[17px] font-bold text-primary-900">
					Editing {edited.name}
				</Dialog.Title>
				<button
					type="button"
					class="h-8 shrink-0 rounded-full border border-primary-300 px-3 text-[13px] text-primary-800"
					onclick={openCopyOfEdited}
				>
					Open a copy
				</button>
			</div>
			{#if editedMixture}
				<TotalsBar {mixtureStore} mixture={editedMixture} />
			{/if}
			<div class="flex-1 overflow-y-auto">
				<MixtureAccordion
					{mixtureStore}
					id={edited.id}
					name={edited.name}
					bind:isAdding={isAddingToEdited}
				/>
				<button
					type="button"
					class="m-2.5 flex h-9 max-w-[calc(100%-1.25rem)] items-center gap-1 rounded-full border border-primary-300 bg-white pl-3 pr-4 text-sm text-primary-800"
					onclick={() => (isAddingToEdited = true)}
				>
					<PlusOutline size="sm" class="shrink-0" />
					<span class="truncate">Add ingredient to {edited.name}</span>
				</button>
			</div>
			<div class="flex gap-2 border-t border-primary-300 bg-white p-2.5">
				<button
					type="button"
					class={[buttonClass, 'bg-white text-primary-800']}
					onclick={cancelEditing}
				>
					Cancel
				</button>
				<Dialog.Close class={[buttonClass, 'bg-primary-800 text-white']}>Done</Dialog.Close>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
