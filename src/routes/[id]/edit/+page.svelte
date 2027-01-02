<script lang="ts">
	import { getTotals } from '#lib/utils.js';
	import MixtureList from '../../../components/MixtureList.svelte';
	import BottomNav from '../../../components/nav/BottomNav.svelte';
	import FilesDrawer from '../../../components/nav/FilesDrawer.svelte';
	import ShareModal from '../../../components/nav/ShareModal.svelte';
	import TotalsPanel from '../../../components/TotalsPanel.svelte';
	import { filesDrawer } from '#lib/files-drawer-store.svelte.ts';
	import { shareModal } from '#lib/share-modal-store.svelte.js';
	import { wideScreen } from '#lib/wide-screen.js';
	import { MixtureStore } from '#lib/mixture-store.svelte.js';
	import { page } from '$app/state';

	import { onDestroy, onMount, setContext, untrack } from 'svelte';
	import { Mixture } from '#lib/mixture.js';
	import { persistenceContext } from '#lib/persistence.js';
	import { getIngredientHash, isSameContent } from '#lib/data-format.js';
	import { isStorageId } from '#lib/storage-id.js';
	import { MIXTURE_STORE_CONTEXT_KEY, type MixtureStoreContext } from '#lib/contexts.js';
	import type { ServerLoadData } from './types.js';

	// UI state
	let mixtureName = $state<string>('');
	let unsubscribeMixture: (() => void) | null = null;
	let persistenceReady = $state(false);
	let isAdding = $state(false);

	// The store on screen, and how many of its changes are still being saved.
	let openStore: MixtureStore | null = null;
	let pendingSaves = 0;
	// Goes up when everything is saved, which is when what is stored can be compared to the store.
	let timesSaved = $state(0);

	/**
	 * Saving an edit changes what is stored, which looks the same as a change synced from another
	 * device. Starting over from our own save would forget the undo history, and any edit made since
	 * then. A change from elsewhere leaves something stored that isn't what is on screen.
	 */
	function isOwnSave(store: MixtureStore, stored: Parameters<typeof isSameContent>[0]) {
		if (pendingSaves > 0) return true;
		return isSameContent(stored, {
			name: store.name,
			rootIngredientId: store.mixture.id,
			ingredients: store.mixture.serialize(),
		});
	}

	// Get server data from page data (now directly from +page.server.ts)
	const serverData = $derived(page.data as ServerLoadData);

	// Function to sync server data with local collections
	async function syncServerData(data: ServerLoadData) {
		if (!data.serverMixture) {
			return; // No server mixture data to sync
		}

		await persistenceContext.isReady(data.storeId);

		// Check if server data is newer than local data
		const localMixture = persistenceContext.mixtureFiles?.findOne(
			{ id: data.storeId },
			{ reactive: false },
		);

		const localIngredientsCollection = persistenceContext.getIngredientsCollection(data.storeId);
		await localIngredientsCollection?.ready();
		const localIngredients = localIngredientsCollection?.find({}).fetch() ?? [];

		console.log('Comparing local and server mixture data for:', data.storeId, {
			localUpdated: localMixture?.updated,
			serverUpdated: data.serverMixture.updated,
			localIngredientCount: localIngredients.length,
			serverIngredientCount: data.serverIngredients?.length ?? 0,
		});

		const shouldUpdate =
			!localMixture ||
			new Date(data.serverMixture.updated) > new Date(localMixture.updated) ||
			localIngredients.length === 0;

		if (shouldUpdate && data.serverIngredients && data.serverIngredients.length > 0) {
			console.log('Syncing server data for:', data.storeId);

			// Sync mixture metadata
			await persistenceContext.mixtureFiles?.replaceOne({ id: data.storeId }, data.serverMixture, {
				upsert: true,
			});

			// Sync ingredients data if provided (controlled by same shouldUpdate flag)
			const ingredientsCollection = persistenceContext.getIngredientsCollection(data.storeId);
			if (ingredientsCollection) {
				await ingredientsCollection.ready();

				console.log(
					'Syncing server ingredients data for:',
					data.storeId,
					data.serverIngredients.length,
					'ingredients',
				);

				// Batch update ingredients
				await ingredientsCollection.batch(async () => {
					await Promise.all(
						data.serverIngredients!.map((ingredient) =>
							ingredientsCollection.replaceOne({ id: ingredient.id }, ingredient, { upsert: true }),
						),
					);
				});
			}
		} else {
			console.log('Local mixture data is up to date for:', data.storeId);
		}
	}

	const mixtureStoreOrErr: MixtureStore | { error: string } = $derived.by(() => {
		const mxId = page.params.id;
		// Looking up a mixture opens a database for its ID, so skip IDs that can't exist.
		if (!isStorageId(mxId)) return { error: `Mixture with ID ${mxId} not found` };
		const mxData = persistenceContext.mixtureFiles?.findOne({ id: mxId });
		const storedIngredients =
			persistenceContext.getIngredientsCollection(mxId)?.find({}).fetch() ?? [];
		if (!mxData) return { error: `Mixture with ID ${mxId} not found` };
		// SignalDB only reports changes to the fields that are read here, outside untrack()
		const { name, desc, rootIngredientId } = mxData;
		const ingredients = storedIngredients.map(({ id, item }) => ({ id, item }));
		void timesSaved;
		try {
			return untrack(() => {
				if (
					openStore?.storeId === mxId &&
					isOwnSave(openStore, { name, rootIngredientId, ingredients })
				) {
					return openStore;
				}
				unsubscribeMixture?.();
				openStore = null;
				mixtureName = name;
				const mixture = Mixture.deserialize(rootIngredientId, ingredients);
				const store = new MixtureStore({
					storeId: mxId,
					name,
					mixture,
					totals: getTotals(mixture),
					ingredientHash: getIngredientHash({ name, desc }, ingredients),
				});
				setContext<MixtureStoreContext>(MIXTURE_STORE_CONTEXT_KEY, store);
				console.log('Initialized mixture store for ID', mxId, store);
				unsubscribeMixture = store.subscribe(async (upd) => {
					pendingSaves++;
					try {
						await persistenceContext.upsertMx({
							id: upd.storeId,
							name: upd.name,
							mixture: upd.mixture,
							starred: mxData.starred, // upsertMx() keeps the star that is stored
						});
						if (pendingSaves === 1) timesSaved++;
					} catch (error) {
						// What is on screen is still right, and the next edit saves all of it again
						console.error('Error saving mixture:', error);
					} finally {
						pendingSaves--;
					}
				});
				openStore = store;
				return store;
			});
		} catch (error) {
			console.error('Error initializing mixture store:', error);
			return { error: error instanceof Error ? error.message : 'Unknown error' };
		}
	});
	const mixtureStore = $derived('error' in mixtureStoreOrErr ? null : mixtureStoreOrErr);
	const storeId = $derived(mixtureStore?.storeId);
	const error = $derived('error' in mixtureStoreOrErr ? mixtureStoreOrErr.error : null);

	// Back and forward can switch to another mixture, which what is open doesn't belong to
	$effect(() => {
		void storeId;
		isAdding = false;
		filesDrawer.close();
		shareModal.close();
	});

	onMount(async () => {
		await persistenceContext.isReady(isStorageId(page.params.id) ? page.params.id : undefined);
		// Sync server data first if available
		if (serverData.serverMixture) {
			await syncServerData(serverData);
		}
		persistenceReady = true;
	});

	onDestroy(() => {
		unsubscribeMixture?.();
	});
</script>

<svelte:head>
	<title>{mixtureName ? `${mixtureName} – Liqueur Solutions` : 'Loading…'}</title>
</svelte:head>

<div
	class={[
		'mx-auto min-h-dvh bg-primary-50 font-sans',
		wideScreen.current && mixtureStore && persistenceReady
			? 'grid grid-cols-[clamp(280px,22vw,360px)_minmax(0,1fr)_clamp(280px,22vw,360px)]'
			: 'max-w-2xl',
	]}
>
	{#if !persistenceReady}
		<div class="p-4 text-gray-600">Loading mixture…</div>
	{:else if error}
		<div class="p-4 text-red-600">Error: {error}</div>
		<div class="p-4">
			<a href="/new" class="text-blue-600 hover:underline">Create a new mixture</a>
		</div>
	{:else if mixtureStore}
		<FilesDrawer {mixtureStore} />
		<!-- A copy has the same ingredient IDs, so start over, or what is open would carry over to it -->
		{#key mixtureStore.storeId}
			<MixtureList {mixtureStore} bind:isAdding />
		{/key}
		{#if wideScreen.current}
			<TotalsPanel {mixtureStore} />
		{:else}
			<BottomNav {mixtureStore} onAdd={() => (isAdding = true)} />
		{/if}
		<ShareModal {mixtureStore} />
	{/if}
</div>
