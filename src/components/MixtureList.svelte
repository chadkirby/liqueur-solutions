<script lang="ts">
	import { StarOutline, StarSolid } from 'flowbite-svelte-icons';
	import debounce from 'lodash.debounce';

	import type { ChangeEventHandler } from 'svelte/elements';
	import MixtureAccordion from './MixtureAccordion.svelte';
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';

	import AuthButtons from './AuthButtons.svelte';
	import TotalsBar from './TotalsBar.svelte';
	import { persistenceContext } from '#lib/persistence.js';

	interface Props {
		mixtureStore: MixtureStore;
		/** Whether the choice of ingredients to add is open */
		isAdding: boolean;
	}

	let { mixtureStore, isAdding = $bindable() }: Props = $props();

	let storeId = $derived(mixtureStore.storeId);

	const handleTitleInput = () =>
		debounce<ChangeEventHandler<HTMLInputElement>>((event) => {
			const newName = (event.target as HTMLInputElement).value;
			mixtureStore.setName(newName);
		}, 100);

	let isStarred = $derived(
		persistenceContext.mixtureFiles?.findOne({ id: storeId }, { fields: { starred: 1 } })
			?.starred ?? false,
	);

	async function handleStar(event?: Event) {
		event?.preventDefault();
		await persistenceContext.toggleStar(storeId);
	}
</script>

<main class="pb-20" data-testid="mixture-list">
	<header class="sticky top-0 z-20">
		<section class="flex items-center gap-x-2 bg-white px-2.5 py-1.5">
			<input
				aria-label="Mixture name"
				value={mixtureStore.name}
				oninput={handleTitleInput()}
				placeholder="Name your mixture"
				autocomplete="off"
				class="h-8 min-w-0 flex-1 truncate rounded-md px-1 -ml-1 text-[17px] font-bold text-primary-900 outline-hidden hover:bg-primary-50 focus:ring-2 focus:ring-blue-200"
			/>
			<button
				type="button"
				onclick={handleStar}
				aria-pressed={isStarred}
				class="flex h-8 shrink-0 items-center gap-1 rounded-full border border-primary-300 bg-white px-3 text-[13px] text-primary-800"
			>
				{#if isStarred}
					<StarSolid size="sm" id="saved-star" /> Saved
				{:else}
					<StarOutline size="sm" id="unsaved-star" /> Save
				{/if}
			</button>
			<AuthButtons />
		</section>
		<TotalsBar {mixtureStore} mixture={mixtureStore.mixture} />
	</header>

	<MixtureAccordion {mixtureStore} id={mixtureStore.mixture.id} bind:isAdding />
</main>

<style>
	:root {
		--screenGray: rgb(0 0 0 / 50%);
		--printGray: rgb(0 0 0 / 75%);
		--mdc-theme-primary: #676778;
		--mdc-theme-secondary: #676778;
	}
</style>
