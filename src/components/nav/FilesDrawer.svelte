<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { sineIn } from 'svelte/easing';
	import { fly } from 'svelte/transition';
	import {
		CloseCircleSolid,
		ArrowRightOutline,
		ArrowUpRightFromSquareOutline,
		StarSolid,
		StarOutline,
	} from 'flowbite-svelte-icons';
	import { version } from '$app/env';
	import { goto } from '$app/navigation';
	import { serializeToUrl } from '#lib/url-serialization.js';
	import { filesDrawer } from '#lib/files-drawer-store.svelte.ts';
	import { isStorageId, toStorageId, type StorageId } from '#lib/storage-id.js';
	import { openFile, openFileInNewTab } from '#lib/open-file.js';
	import { type MixtureStore } from '#lib/mixture-store.svelte.js';
	import CloseIcon from '../ui-primitives/CloseIcon.svelte';
	import Button from '../ui-primitives/Button.svelte';
	import { getIngredientHash, type UnifiedSerializationDataV2 } from '#lib/data-format.js';
	import Helper from '../ui-primitives/Helper.svelte';
	import { decompress, deserialize } from '#lib/url-serialization.js';
	import { Mixture } from '#lib/mixture.js';
	import { resolveRelativeUrl } from '#lib/utils.js';

	import { persistenceContext } from '#lib/persistence.js';

	const [commit, commitTime] = version.split(' ');
	const versionDate = new Date(commitTime).toLocaleString(navigator.language, {
		dateStyle: 'medium',
		timeStyle: 'short',
	});

	interface Props {
		mixtureStore: MixtureStore;
	}

	const tempFiles = $derived(
		persistenceContext.mixtureFiles?.find({ starred: false }, { sort: { updated: -1 } }).fetch(),
	);
	const starredFiles = $derived(
		persistenceContext.mixtureFiles?.find({ starred: true }, { sort: { updated: -1 } }).fetch(),
	);

	const { mixtureStore }: Props = $props();

	/* svelte-ignore state_referenced_locally */
	let showTempFiles = $state(starredFiles?.length === 0);
	const files = $derived([
		...(starredFiles ? starredFiles : []),
		...(showTempFiles && tempFiles ? tempFiles : []),
	]);

	let drawerStatus = $derived(filesDrawer.isOpen);

	let dialogElement: HTMLElement | null = $state(null);
	// Focus the dialog itself, or its first button would look highlighted when it opens
	function focusDialog(event: Event) {
		event.preventDefault();
		dialogElement?.focus();
	}

	function openCopy() {
		filesDrawer.close();
		const copyUrl = serializeToUrl(`${mixtureStore.name} Copy`, mixtureStore.mixture);
		goto(`${copyUrl.pathname}${copyUrl.search}`, { refreshAll: true });
	}

	async function removeItem(key: string) {
		const id = toStorageId(key);
		await persistenceContext.removeMixture(id);
	}

	function domIdFor(key: string, id: StorageId) {
		return `files-drawer-${key}-${id.slice(1)}`;
	}

	// keep track of whether the shift or meta key is pressed
	let modifierKey = $state(false);
	$effect(() => {
		if (drawerStatus) {
			const handleKeyDown = (e: KeyboardEvent) => {
				modifierKey = e.shiftKey || e.metaKey;
			};
			const handleKeyUp = (e: KeyboardEvent) => {
				modifierKey = e.shiftKey || e.metaKey;
			};

			window.addEventListener('keydown', handleKeyDown);
			window.addEventListener('keyup', handleKeyUp);

			return () => {
				window.removeEventListener('keydown', handleKeyDown);
				window.removeEventListener('keyup', handleKeyUp);
			};
		}
	});

	const goToFile = (id: StorageId) => {
		return () => {
			filesDrawer.close();
			if (modifierKey) {
				openFileInNewTab(id);
			} else {
				openFile(id);
			}
		};
	};

	function addToMixture(id: StorageId, name: string) {
		return async () => {
			filesDrawer.close();
			const data = await persistenceContext.getExportData(id);
			if (!data) {
				console.error('Failed to load mixture data for', id);
				return;
			}
			try {
				const mixture = Mixture.deserialize(data.mx.rootIngredientId, data.ingredients);
				if (mixture && mixture.isValid) {
					mixtureStore.addIngredientTo(filesDrawer.parentId, {
						name,
						mass: mixture.mass,
						item: mixture,
					});
				}
			} catch (error) {
				console.error('Failed to parse mixture data', error);
			}
		};
	}

	async function handleExport() {
		// download a json file with all the shown files
		const data = files?.filter((f) => f.starred) || [];
		const exportData: Array<UnifiedSerializationDataV2 | null> = await Promise.all(
			data.map((f) => {
				return persistenceContext.getExportData(f.id);
			}),
		);
		const blob = new Blob(
			[
				JSON.stringify(
					exportData.filter((f) => f),
					null,
					2,
				),
			],
			{ type: 'application/json' },
		);
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = 'saved-mixtures.json';
		a.click();
		URL.revokeObjectURL(url);
	}

	let importFiles: FileList | undefined = $state();

	async function writeUnlessExists(item: UnifiedSerializationDataV2): Promise<void> {
		const { mx, ingredients } = item;
		if (!isStorageId(mx.id)) return;
		if (!persistenceContext.mixtureFiles) return;
		const hash = getIngredientHash(mx, ingredients);
		if (persistenceContext.mixtureFiles.findOne({ hash })) return;
		const mixture = Mixture.deserialize(mx.rootIngredientId, ingredients);
		await persistenceContext.createMx({ id: mx.id, name: mx.name, mixture, starred: true });
	}

	$effect(() => {
		if (importFiles) {
			const reader = new FileReader();
			reader.onload = async () => {
				const data = JSON.parse(reader.result as string);
				// Import one at a time, so each duplicate check sees the mixtures saved before it.
				for (const item of data) {
					try {
						if ('href' in item && 'name' in item) {
							const url = new URL(resolveRelativeUrl(item.href));
							const data = decompress(url.searchParams);
							await writeUnlessExists(data);
						} else {
							const data = deserialize(item);
							await writeUnlessExists(data);
						}
					} catch (error) {
						console.warn('Invalid file format', error);
					}
				}
			};
			reader.readAsText(importFiles[0]);
		}
	});
</script>

{#snippet header()}
	<div class="sticky top-0 z-10 flex items-center border-b border-primary-200 bg-white">
		<section class="flex flex-col items-center">
			<Dialog.Title
				level={2}
				class="inline-flex items-center p-4 text-lg font-semibold text-primary-500"
			>
				Saved Mixtures
			</Dialog.Title>
			<!-- show all files or only starred files checkbox -->
			<div class="flex flex-row items-center mb-1 ml-4">
				<input type="checkbox" bind:checked={showTempFiles} class="mr-2" id="show-temp-files" />
				<label for="show-temp-files" class="text-sm text-primary-500 cursor-pointer">
					Show temp files
				</label>
			</div>
		</section>
		<Dialog.Close
			aria-label="Close drawer"
			class="ms-auto inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-200 hover:text-gray-900"
		>
			<CloseIcon />
		</Dialog.Close>
	</div>
{/snippet}

{#snippet fileList()}
	<div class="mb-3 flex gap-2">
		<Button id="new-button" class="flex-1 py-1.5" onclick={() => openFile(null)}>
			New mixture
		</Button>
		<Button id="open-copy-button" class="flex-1 py-1.5" onclick={openCopy}>Copy this one</Button>
	</div>
	{#each files as { name, id, desc, updated, starred } (id)}
		{@const lastAccess = new Date(updated).toLocaleDateString(navigator.language, {
			year: '2-digit',
			month: 'numeric',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit',
			hour12: true,
		})}
		{@const isCurrent = id === mixtureStore?.storeId}
		<div class="flex flex-col pb-1 border-b-secondary-200 border-b-2">
			<div class="flex flex-col items-start mb-1 w-full text-sm">
				<div class="flex flex-row items-center w-full">
					<Button onclick={() => persistenceContext.toggleStar(id)}>
						{#if starred}
							<StarSolid size="xs" />
						{:else}
							<StarOutline size="xs" />
						{/if}
					</Button>
					<span class="text-primary-800 font-medium ml-2">{name}</span>
					<span class="text-primary-600 text-xs ml-auto">({lastAccess})</span>
				</div>
				<span class="text-xs text-primary-800">{desc}</span>
			</div>
			<div class="flex flex-row justify-around">
				<Button
					id={domIdFor('remove', id)}
					tooltip={`Delete ${name}`}
					tooltipSide="bottom"
					onclick={() => removeItem(id)}
					disabled={isCurrent}
					class="px-1.5 text-primary-600"
				>
					<CloseCircleSolid size="sm" />
					Delete
				</Button>

				<Button
					id={domIdFor('open', id)}
					tooltip={`Open ${name}${modifierKey ? ' in new tab' : ''}`}
					onclick={goToFile(id)}
					disabled={isCurrent}
					class="px-1.5 text-primary-600"
				>
					Open
					<ArrowUpRightFromSquareOutline size="sm" />
				</Button>

				<Button
					id={domIdFor('add', id)}
					tooltip={`Add ${name} into current mixture`}
					onclick={addToMixture(id, name)}
					disabled={isCurrent}
					class="px-1.5 text-primary-600"
				>
					Add
					<ArrowRightOutline size="md" />
				</Button>
			</div>
		</div>
	{/each}
	<!-- export-all button -->
	<div class="flex flex-col justify-center mt-4 gap-4">
		<Button class="px-2 py-1 text-primary-600" onclick={handleExport}>Export All</Button>
		<section>
			<Helper>Import</Helper>
			<input
				type="file"
				bind:files={importFiles}
				class="block w-full cursor-pointer rounded-lg border border-gray-300 bg-gray-50 text-sm text-gray-900 file:mr-1 file:cursor-pointer file:border file:border-solid file:border-gray-500 file:bg-[#efefef] file:px-1.5 file:py-0.5"
			/>
		</section>
		<p class="text-xs text-primary-600" data-testid="app-version">
			Version {versionDate} ({commit})
		</p>
	</div>
{/snippet}

<Dialog.Root bind:open={filesDrawer.isOpen}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50" />
		<Dialog.Content forceMount bind:ref={dialogElement} onOpenAutoFocus={focusDialog}>
			{#snippet child({ props, open })}
				{#if open}
					<div
						{...props}
						transition:fly={{ x: -320, duration: 200, easing: sineIn }}
						class="fixed inset-y-0 left-0 z-50 flex h-full w-80 flex-col overflow-y-auto bg-white outline-hidden"
					>
						{@render header()}
						<div class="flex-1 overflow-y-auto px-4 mt-2">
							{@render fileList()}
						</div>
					</div>
				{/if}
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
