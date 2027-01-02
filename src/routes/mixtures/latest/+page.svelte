<script lang="ts">
	// The home screen app starts here, because iOS closes it whenever it needs the memory
	import { goto } from '$app/navigation';
	import { getLastOpened, setLastOpened } from '#lib/last-opened.js';
	import { persistenceContext } from '#lib/persistence.js';
	import { onMount } from 'svelte';

	onMount(async () => {
		await persistenceContext.isReady();
		const mixtures = persistenceContext.mixtureFiles;
		const latest =
			mixtures?.findOne({ id: getLastOpened() }, { reactive: false }) ??
			mixtures?.findOne({}, { sort: { updated: -1 }, reactive: false });
		if (latest) setLastOpened(latest.id); // Keeps it from being cleaned up before it opens
		goto(latest ? `/${latest.id}/edit` : '/new', { replace: true });
	});
</script>

<p>Opening your last mixture...</p>
