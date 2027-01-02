<script lang="ts">
	import ShareModal from './ShareModal.svelte';
	import FilesDrawer from './FilesDrawer.svelte';
	import { filesDrawer } from '#lib/files-drawer-store.svelte.ts';
	import Tooltip from '../ui-primitives/Tooltip.svelte';
	import {
		FileOutline,
		ListOutline,
		ArrowUpFromBracketOutline,
		FileCopyOutline,
		UndoOutline,
		RedoOutline,
	} from 'flowbite-svelte-icons';
	import { goto } from '$app/navigation';
	import { shareModal } from '#lib/share-modal-store.svelte.ts';
	import { MixtureStore } from '#lib/mixture-store.svelte.js';
	import { openFile } from '#lib/open-file.js';
	import { serializeToUrl } from '#lib/url-serialization.js';

	interface Props {
		mixtureStore: MixtureStore;
	}

	let { mixtureStore }: Props = $props();
	let disableUndo = $derived(mixtureStore.undoCount === 0);
	let disableRedo = $derived(mixtureStore.redoCount === 0);

	function openCopy() {
		const copyUrl = serializeToUrl(`${mixtureStore.name} Copy`, mixtureStore.mixture);
		goto(`${copyUrl.pathname}${copyUrl.search}`, {
			refreshAll: true,
		});
	}

	interface NavButton {
		id: string;
		label: string;
		/** Defaults to the label */
		tooltip?: string;
		disabled?: boolean;
		onclick: () => void;
		Icon: typeof FileOutline;
	}

	const btnClass = `
  inline-flex
  items-center
  justify-center
  w-10
  h-10
  font-medium
  bg-secondary-600
  rounded-full
  hover:bg-secondary-700
  group
  focus:ring-4
  focus:ring-secondary-300
  focus:outline-hidden
  `;
</script>

{#snippet navButton({ id, label, tooltip = label, disabled = false, onclick, Icon }: NavButton)}
	<Tooltip text={tooltip} {id} {disabled} {onclick}>
		{#snippet trigger(props)}
			<button {...props} type="button" {disabled} aria-label={label} class={btnClass}>
				<Icon class={disabled ? 'text-primary-500' : 'text-primary-100'} />
			</button>
		{/snippet}
	</Tooltip>
{/snippet}

<nav
	class="w-full z-30 border-primary-200 fixed h-16 max-w-lg -translate-x-1/2 rtl:translate-x-1/2 bg-white border rounded-full bottom-4 start-1/2"
>
	<section class="h-full max-w-lg mx-auto flex items-center justify-around">
		{@render navButton({
			id: 'file-drawer-button',
			label: 'Files',
			tooltip: 'Show saved mixture files',
			onclick: () => filesDrawer.openWith(null),
			Icon: ListOutline,
		})}

		<section class="flex flex-row gap-4">
			{@render navButton({
				id: 'undo-button',
				label: 'Undo',
				disabled: disableUndo,
				onclick: () => mixtureStore.undo(),
				Icon: UndoOutline,
			})}
			{@render navButton({
				id: 'redo-button',
				label: 'Redo',
				disabled: disableRedo,
				onclick: () => mixtureStore.redo(),
				Icon: RedoOutline,
			})}
		</section>
		<section class="flex flex-row gap-4">
			{@render navButton({
				id: 'new-button',
				label: 'New File',
				tooltip: 'Create a new mixture',
				onclick: () => openFile(null),
				Icon: FileOutline,
			})}
			{@render navButton({
				id: 'open-copy-button',
				label: 'Open a copy',
				tooltip: 'Open a copy of this mixture',
				onclick: openCopy,
				Icon: FileCopyOutline,
			})}
		</section>
		{@render navButton({
			id: 'share-button',
			label: 'Share',
			tooltip: 'Share this mixture',
			onclick: shareModal.open,
			Icon: ArrowUpFromBracketOutline,
		})}
	</section>
</nav>

<FilesDrawer {mixtureStore} />
<ShareModal {mixtureStore} />
