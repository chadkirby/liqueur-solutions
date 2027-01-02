<!-- The ingredients that can be added to a mixture, in a panel over the bottom of the screen -->
<script lang="ts">
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import { Dialog } from 'bits-ui';
	import { fade, fly } from 'svelte/transition';
	import AddComponent from './nav/AddComponent.svelte';
	import CloseIcon from './ui-primitives/CloseIcon.svelte';

	interface Props {
		mixtureStore: MixtureStore;
		/** The mixture to add to */
		parentId: string;
		open: boolean;
		/** Called with the ID of what was added */
		onAdd: (id: string) => void;
	}

	let { mixtureStore, parentId, open = $bindable(), onAdd }: Props = $props();
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay forceMount>
			{#snippet child({ props, open: isOpen })}
				{#if isOpen}
					<div
						{...props}
						transition:fade={{ duration: 150 }}
						class="fixed inset-0 z-40 bg-primary-900/50"
					></div>
				{/if}
			{/snippet}
		</Dialog.Overlay>
		<Dialog.Content forceMount>
			{#snippet child({ props, open: isOpen })}
				{#if isOpen}
					<div
						{...props}
						transition:fly={{ y: 200, duration: 200 }}
						class="fixed inset-x-0 bottom-0 z-40 mx-auto max-h-[90dvh] max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-4 pb-6 outline-hidden"
					>
						<div class="mb-3 flex items-center justify-between">
							<Dialog.Title class="text-lg font-semibold text-primary-900">
								Add an ingredient
							</Dialog.Title>
							<Dialog.Close
								aria-label="Close"
								class="-my-2 -mr-2 flex h-11 w-11 items-center justify-center text-primary-600"
							>
								<CloseIcon />
							</Dialog.Close>
						</div>
						<AddComponent
							{mixtureStore}
							componentId={parentId}
							callback={(id) => {
								open = false;
								onAdd(id);
							}}
						/>
					</div>
				{/if}
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
