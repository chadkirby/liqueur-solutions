<!-- The ingredients that can be added to a mixture, in a panel over the bottom of the screen -->
<script lang="ts">
	import { filesDrawer } from '#lib/files-drawer-store.svelte.ts';
	import { SubstanceComponent } from '#lib/ingredients/substance-component.js';
	import { citrusFactory, newSpirit, newSyrup } from '#lib/mixture-factories.js';
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import type { IngredientToAdd } from '#lib/mixture-types.js';
	import { Mixture } from '#lib/mixture.js';
	import { Dialog } from 'bits-ui';
	import { fade, fly } from 'svelte/transition';
	import CloseIcon from './ui-primitives/CloseIcon.svelte';

	interface Props {
		mixtureStore: MixtureStore;
		/** The mixture to add to */
		parentId: string;
		/** What that mixture is called, if it is inside another one */
		parentName?: string;
		open: boolean;
		/**
		 * Called with the ID of an empty mixture that was added, which has to be filled, and with the
		 * whole mixture as it was before
		 */
		onAddEmpty: (id: string, before: Mixture) => void;
	}

	let {
		mixtureStore,
		parentId,
		parentName,
		open: isOpen = $bindable(),
		onAddEmpty,
	}: Props = $props();

	function add(ingredient: Omit<IngredientToAdd, 'name'> & { name?: string }) {
		return mixtureStore.addIngredientTo(parentId, { name: '', ...ingredient });
	}
	function addMixture(item: Mixture) {
		return add({ item, mass: item.mass });
	}

	const choices: { name: string; startsWith: string; add: () => void }[] = [
		{ name: 'Spirit', startsWith: '100 ml at 40%', add: () => addMixture(newSpirit(100, 40)) },
		{
			name: 'Sweetener',
			startsWith: '100 g sucrose',
			add: () => add({ item: SubstanceComponent.new('sucrose'), mass: 100 }),
		},
		{ name: 'Syrup', startsWith: '100 ml at 50%', add: () => addMixture(newSyrup(100, 50)) },
		{
			name: 'Water',
			startsWith: '100 ml',
			add: () => add({ item: SubstanceComponent.new('water'), mass: 100 }),
		},
		{
			name: 'Citrus juice',
			startsWith: '100 g lemon',
			add: () =>
				add({
					name: 'lemon juice',
					item: citrusFactory.lemon(1000),
					mass: 100,
				}),
		},
		{
			name: 'Acid',
			startsWith: '10 g citric acid',
			add: () => add({ item: SubstanceComponent.new('citric-acid'), mass: 10 }),
		},
		{
			name: 'Salt',
			startsWith: '1 g sodium citrate',
			add: () => add({ item: SubstanceComponent.new('sodium-citrate'), mass: 1 }),
		},
		{
			name: 'Saved mixture',
			startsWith: 'Pick from your list',
			add: () => filesDrawer.openWith(parentId),
		},
		{
			name: 'Empty mixture',
			startsWith: 'Build a part from scratch',
			add: () => {
				const before = mixtureStore.snapshot().mixture;
				onAddEmpty(add({ item: new Mixture(), mass: 100 }), before);
			},
		},
	];
</script>

<Dialog.Root bind:open={isOpen}>
	<Dialog.Portal>
		<Dialog.Overlay forceMount>
			{#snippet child({ props, open })}
				{#if open}
					<div
						{...props}
						transition:fade={{ duration: 150 }}
						class="fixed inset-0 z-40 bg-primary-900/50"
					></div>
				{/if}
			{/snippet}
		</Dialog.Overlay>
		<Dialog.Content forceMount>
			{#snippet child({ props, open })}
				{#if open}
					<div
						{...props}
						transition:fly={{ y: 200, duration: 200 }}
						class="fixed inset-x-0 bottom-0 z-40 mx-auto max-h-[90dvh] max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-4 pb-6 outline-hidden lg:inset-0 lg:m-auto lg:h-fit lg:max-w-xl lg:rounded-2xl"
					>
						<div class="mb-3 flex items-center justify-between">
							<Dialog.Title class="text-lg font-semibold text-primary-900">
								{parentName ? `Add an ingredient to ${parentName}` : 'Add an ingredient'}
							</Dialog.Title>
							<Dialog.Close
								aria-label="Close"
								class="-my-2 -mr-2 flex h-11 w-11 items-center justify-center text-primary-600"
							>
								<CloseIcon />
							</Dialog.Close>
						</div>
						<div class="grid grid-cols-2 gap-2">
							{#each choices as { name, startsWith, add } (name)}
								<button
									type="button"
									onclick={() => {
										isOpen = false;
										add();
									}}
									class="rounded-xl border border-primary-300 px-3 py-2 text-left hover:bg-primary-50"
								>
									<span class="block font-semibold text-primary-900">{name}</span>
									<span class="block text-[13px] text-primary-600">{startsWith}</span>
								</button>
							{/each}
						</div>
					</div>
				{/if}
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
