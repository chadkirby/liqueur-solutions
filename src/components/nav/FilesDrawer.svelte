<script lang="ts">
	import { Dialog, DropdownMenu } from 'bits-ui';
	import { onDestroy } from 'svelte';
	import { sineIn } from 'svelte/easing';
	import { fly } from 'svelte/transition';
	import {
		DotsHorizontalOutline,
		PlusOutline,
		StarSolid,
		StarOutline,
	} from 'flowbite-svelte-icons';
	import { version } from '$app/env';
	import { goto } from '$app/navigation';
	import { filesDrawer } from '#lib/files-drawer-store.svelte.ts';
	import { isStorageId } from '#lib/storage-id.js';
	import { openFile } from '#lib/open-file.js';
	import { type MixtureStore } from '#lib/mixture-store.svelte.js';
	import CloseIcon from '../ui-primitives/CloseIcon.svelte';
	import Button from '../ui-primitives/Button.svelte';
	import { getIngredientHash, type UnifiedSerializationDataV2 } from '#lib/data-format.js';
	import { decompress, deserialize, serializeToUrl } from '#lib/url-serialization.js';
	import { Mixture } from '#lib/mixture.js';
	import { describeDay, summarize } from '#lib/mixture-summary.js';
	import { resolveRelativeUrl } from '#lib/utils.js';

	import { persistenceContext } from '#lib/persistence.js';
	import { wideScreen } from '#lib/wide-screen.js';

	const [commit, commitTime] = version.split(' ');
	const versionDate = new Date(commitTime).toLocaleString(navigator.language, {
		dateStyle: 'medium',
		timeStyle: 'short',
	});

	interface Props {
		mixtureStore: MixtureStore;
	}

	const { mixtureStore }: Props = $props();

	let search = $state('');
	$effect(() => {
		// Start over whenever the drawer opens or closes
		void filesDrawer.isOpen;
		search = '';
	});
	// The list is also where a mixture is picked to add to another one
	let isPickingInDrawer = $derived(filesDrawer.parentId !== null);
	// On wide screens the list is always there, so the drawer is only for picking
	let isDrawerOpen = $derived(filesDrawer.isOpen && (isPickingInDrawer || !wideScreen.current));

	function findMixtures(starred: boolean) {
		const found = persistenceContext.mixtureFiles?.find({ starred }, { sort: { updated: -1 } });
		const words = search.toLowerCase().split(/\s+/).filter(Boolean);
		return (found?.fetch() ?? [])
			.map((file) => ({ ...file, summary: summarize(file.desc) }))
			.filter(({ name, summary }) => {
				const text = `${name} ${summary}`.toLowerCase();
				return words.every((word) => text.includes(word));
			});
	}
	const savedFiles = $derived(findMixtures(true));
	const recentFiles = $derived(findMixtures(false));

	let dialogElement: HTMLElement | null = $state(null);
	// Focus the dialog itself, or its first button would look highlighted when it opens
	function focusDialog(event: Event) {
		event.preventDefault();
		dialogElement?.focus();
	}

	async function load(id: string) {
		const data = await persistenceContext.getExportData(id);
		if (!data) throw new Error(`Mixture ${id} not found`);
		return { data, mixture: Mixture.deserialize(data.mx.rootIngredientId, data.ingredients) };
	}

	async function openCopy(id: string) {
		const { data, mixture } = await load(id);
		filesDrawer.close();
		const copyUrl = serializeToUrl(`${data.mx.name} Copy`, mixture);
		goto(`${copyUrl.pathname}${copyUrl.search}`, { refreshAll: true });
	}

	async function addToMixture(id: string, parentId: string | null) {
		const { data, mixture } = await load(id);
		filesDrawer.close();
		if (!mixture.isValid) return;
		mixtureStore.addIngredientTo(parentId, {
			name: data.mx.name,
			mass: mixture.mass,
			item: mixture,
		});
	}

	// What to say at the bottom, and how to undo it
	let message = $state<{ text: string; undo?: () => void } | null>(null);
	let messageTimer: ReturnType<typeof setTimeout> | undefined;
	function showMessage(text: string, undo?: () => void) {
		clearTimeout(messageTimer);
		message = { text, undo };
		messageTimer = setTimeout(() => (message = null), 10_000);
	}
	onDestroy(() => clearTimeout(messageTimer));

	/** Do something with a mixture, and say so if it fails. */
	async function attempt(action: () => Promise<void>, problem: string) {
		try {
			await action();
		} catch (error) {
			console.error(problem, error);
			showMessage(problem);
		}
	}

	async function remove(id: string, name: string) {
		// Without its ingredients, such as when it's only on the server, it can't be brought back
		const loaded = await load(id).catch(() => null);
		const removal = persistenceContext.removeMixture(id);
		const undo = async () => {
			message = null;
			const { starred, updated } = loaded!.data.mx;
			await removal.catch(() => {});
			await persistenceContext.createMx(
				{ id, name, mixture: loaded!.mixture, starred },
				{ updated },
			);
		};
		showMessage(
			`Deleted “${name}”`,
			loaded ? () => attempt(undo, `Couldn’t bring back “${name}”.`) : undefined,
		);
		await removal;
	}

	async function handleExport() {
		// download a json file with all the saved mixtures
		const data = persistenceContext.mixtureFiles?.find({ starred: true }).fetch() ?? [];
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

	type FileRow = (typeof savedFiles)[number];

	const menuItemClass =
		'cursor-pointer px-4 py-2.5 text-primary-900 outline-hidden data-disabled:cursor-default data-disabled:opacity-40 data-highlighted:bg-primary-100';
</script>

{#snippet fileRow({ id, name, summary, updated, starred }: FileRow, isPicking: boolean)}
	{@const isCurrent = id === mixtureStore.storeId}
	<li class="flex items-center border-b border-primary-200 bg-white" data-testid="mixture-row">
		<button
			type="button"
			aria-label={`Save ${name}`}
			aria-pressed={starred}
			onclick={() => persistenceContext.toggleStar(id)}
			class="flex h-14 w-11 shrink-0 items-center justify-center text-primary-600"
		>
			{#if starred}
				<StarSolid size="sm" />
			{:else}
				<StarOutline size="sm" />
			{/if}
		</button>
		{#snippet nameAndSummary()}
			<span class="block truncate font-semibold text-primary-900">{name}</span>
			<span class="block truncate text-[13px] text-primary-600">
				{isCurrent ? `Open now · ${summary}` : `${summary} · ${describeDay(updated)}`}
			</span>
		{/snippet}
		{#if isPicking}
			<button
				type="button"
				disabled={isCurrent}
				onclick={() =>
					attempt(() => addToMixture(id, filesDrawer.parentId), `Couldn’t add “${name}”.`)
				}
				class="min-w-0 flex-1 py-2 pr-3 text-left disabled:opacity-50"
			>
				{@render nameAndSummary()}
			</button>
		{:else}
			<!-- A full page load, like everywhere else that opens a mixture -->
			<a
				href={`/${id}/edit`}
				data-sveltekit-reload
				aria-current={isCurrent ? 'page' : undefined}
				onclick={(event) => {
					if (!isCurrent || event.metaKey || event.ctrlKey || event.shiftKey) return;
					event.preventDefault();
					filesDrawer.close();
				}}
				class="min-w-0 flex-1 py-2"
			>
				{@render nameAndSummary()}
			</a>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger
					aria-label={`More for ${name}`}
					class="flex h-14 w-11 shrink-0 items-center justify-center text-primary-700"
				>
					<DotsHorizontalOutline />
				</DropdownMenu.Trigger>
				<DropdownMenu.Portal>
					<DropdownMenu.Content
						align="end"
						collisionPadding={8}
						class="z-50 min-w-48 rounded-xl border border-primary-300 bg-white py-1 shadow-lg outline-hidden"
					>
						<DropdownMenu.Item
							class={menuItemClass}
							onSelect={() => attempt(() => openCopy(id), `Couldn’t copy “${name}”.`)}
						>
							Make a copy
						</DropdownMenu.Item>
						<DropdownMenu.Item
							class={menuItemClass}
							disabled={isCurrent}
							onSelect={() => attempt(() => addToMixture(id, null), `Couldn’t add “${name}”.`)}
						>
							Add to current mixture
						</DropdownMenu.Item>
						<DropdownMenu.Item
							class={[menuItemClass, 'text-red-700']}
							disabled={isCurrent}
							onSelect={() => attempt(() => remove(id, name), `Couldn’t delete “${name}”.`)}
						>
							Delete
						</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Portal>
			</DropdownMenu.Root>
		{/if}
	</li>
{/snippet}

{#snippet section(title: string, note: string, files: FileRow[], isPicking: boolean)}
	{#if files.length}
		<section aria-label={title}>
			<h3 class="px-3.5 pb-1.5 pt-3 text-[13px] text-primary-600">
				<span class="font-semibold text-primary-800">{title}</span>
				{note}
			</h3>
			<ul class="border-t border-primary-200">
				{#each files as file (file.id)}
					{@render fileRow(file, isPicking)}
				{/each}
			</ul>
		</section>
	{/if}
{/snippet}

{#snippet messageBar()}
	{#if message}
		<div
			role="status"
			class="flex items-center justify-between gap-3 rounded-xl bg-primary-800 py-1 pl-4 pr-1 text-white shadow-lg"
		>
			<span class="min-w-0 truncate py-2">{message.text}</span>
			{#if message.undo}
				<button type="button" onclick={message.undo} class="shrink-0 px-3 py-2 font-semibold">
					Undo
				</button>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet list(isPicking: boolean)}
	<div class="flex-1 overflow-y-auto pb-6">
		<input
			type="search"
			aria-label="Search mixtures"
			placeholder="Search mixtures"
			bind:value={search}
			class="mx-3.5 mt-2.5 block h-10 w-[calc(100%-1.75rem)] rounded-lg border border-primary-300 px-3 text-base outline-hidden focus:ring-2 focus:ring-blue-200"
		/>
		{@render section('Saved', '', savedFiles, isPicking)}
		{@render section('Recent', '· deleted after 30 days unless saved', recentFiles, isPicking)}
		{#if !savedFiles.length && !recentFiles.length}
			<p class="px-3.5 py-6 text-center text-primary-600">
				{search ? `Nothing matches “${search}”.` : 'No mixtures yet.'}
			</p>
		{/if}
		{#if !isPicking}
			<div class="mt-6 flex flex-col gap-4 px-3.5">
				<Button class="bg-white px-2 py-2 text-primary-700" onclick={handleExport}>
					Export saved mixtures
				</Button>
				<label class="text-[13px] text-primary-600">
					Import mixtures
					<input
						type="file"
						bind:files={importFiles}
						class="mt-1 block w-full cursor-pointer rounded-lg border border-gray-300 bg-gray-50 text-sm text-gray-900 file:mr-1 file:cursor-pointer file:border file:border-solid file:border-gray-500 file:bg-[#efefef] file:px-1.5 file:py-0.5"
					/>
				</label>
				<p class="text-xs text-primary-600" data-testid="app-version">
					Version {versionDate} ({commit})
				</p>
			</div>
		{/if}
	</div>
{/snippet}

{#snippet newButton()}
	<button
		id="new-button"
		type="button"
		onclick={() => openFile(null)}
		class="flex h-8 items-center gap-1 rounded-full border border-primary-300 px-3 text-[13px] text-primary-800"
	>
		<PlusOutline size="sm" /> New
	</button>
{/snippet}

<Dialog.Root bind:open={() => isDrawerOpen, (open) => (filesDrawer.isOpen = open)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-primary-900/30" />
		<Dialog.Content forceMount bind:ref={dialogElement} onOpenAutoFocus={focusDialog}>
			{#snippet child({ props, open })}
				{#if open}
					<div
						{...props}
						transition:fly={{ x: -320, duration: 200, easing: sineIn }}
						class="fixed inset-y-0 left-0 z-50 flex w-full flex-col bg-primary-50 outline-hidden sm:w-96"
					>
						<div class="flex items-center gap-2 bg-white px-3.5 py-1.5">
							<Dialog.Title
								level={2}
								class="flex-1 truncate text-[17px] font-bold text-primary-900"
							>
								{isPickingInDrawer ? 'Add a mixture' : 'Mixtures'}
							</Dialog.Title>
							{#if !isPickingInDrawer}{@render newButton()}{/if}
							<Dialog.Close
								aria-label="Close"
								class="-mr-2 flex h-11 w-11 items-center justify-center text-primary-700"
							>
								<CloseIcon />
							</Dialog.Close>
						</div>
						{@render list(isPickingInDrawer)}
						<div class="absolute inset-x-3.5 bottom-3.5">{@render messageBar()}</div>
					</div>
				{/if}
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

{#if wideScreen.current}
	<aside
		aria-label="Mixtures"
		class="sticky top-0 flex h-dvh flex-col border-r border-primary-200 bg-primary-50"
	>
		<div class="flex h-11 shrink-0 items-center justify-between bg-white px-3.5">
			<h2 class="text-[17px] font-bold text-primary-900">Mixtures</h2>
			{@render newButton()}
		</div>
		{@render list(false)}
		{#if !isDrawerOpen}
			<div class="absolute inset-x-3.5 bottom-3.5">{@render messageBar()}</div>
		{/if}
	</aside>
{:else if !isDrawerOpen}
	<!-- The message stays when the list closes, above the bottom bar -->
	<div class="fixed inset-x-3.5 bottom-20 z-30 mx-auto max-w-sm">{@render messageBar()}</div>
{/if}
