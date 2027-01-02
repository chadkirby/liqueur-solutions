<script lang="ts">
	import { filesDrawer } from '#lib/files-drawer-store.svelte.ts';
	import { MixtureStore } from '#lib/mixture-store.svelte.js';
	import { shareModal } from '#lib/share-modal-store.svelte.ts';
	import {
		ArrowUpFromBracketOutline,
		ListOutline,
		PlusOutline,
		RedoOutline,
		UndoOutline,
	} from 'flowbite-svelte-icons';
	import FilesDrawer from './FilesDrawer.svelte';
	import ShareModal from './ShareModal.svelte';

	interface Props {
		mixtureStore: MixtureStore;
		onAdd: () => void;
	}

	let { mixtureStore, onAdd }: Props = $props();

	interface NavButton {
		id: string;
		label: string;
		disabled?: boolean;
		isMain?: boolean;
		onclick: () => void;
		Icon: typeof ListOutline;
	}
</script>

{#snippet navButton({ id, label, disabled = false, isMain = false, onclick, Icon }: NavButton)}
	<button
		{id}
		type="button"
		{disabled}
		{onclick}
		class={[
			'flex h-12 min-w-14 flex-col items-center justify-center rounded-xl px-2 text-xs',
			isMain ? 'bg-primary-800 text-white' : 'text-primary-700 disabled:text-primary-400',
		]}
	>
		<Icon />
		{label}
	</button>
{/snippet}

<nav
	aria-label="Mixture"
	class="no-print fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-2xl items-center justify-around border-t border-primary-300 bg-white px-1 py-1.5"
>
	{@render navButton({
		id: 'file-drawer-button',
		label: 'Mixtures',
		onclick: () => filesDrawer.openWith(null),
		Icon: ListOutline,
	})}
	{@render navButton({
		id: 'undo-button',
		label: 'Undo',
		disabled: mixtureStore.undoCount === 0,
		onclick: () => mixtureStore.undo(),
		Icon: UndoOutline,
	})}
	{@render navButton({
		id: 'redo-button',
		label: 'Redo',
		disabled: mixtureStore.redoCount === 0,
		onclick: () => mixtureStore.redo(),
		Icon: RedoOutline,
	})}
	{@render navButton({
		id: 'add-button',
		label: 'Add',
		isMain: true,
		onclick: onAdd,
		Icon: PlusOutline,
	})}
	{@render navButton({
		id: 'share-button',
		label: 'Share',
		onclick: shareModal.open,
		Icon: ArrowUpFromBracketOutline,
	})}
</nav>

<FilesDrawer {mixtureStore} />
<ShareModal {mixtureStore} />

<style>
	@media print {
		.no-print {
			display: none;
		}
	}
</style>
