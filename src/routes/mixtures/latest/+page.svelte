<script lang="ts">
	// The home screen app starts here, because iOS closes it whenever it needs the memory
	import { goto } from '$app/navigation';
	import { persistenceContext } from '#lib/persistence.js';
	import { onMount } from 'svelte';

	onMount(async () => {
		await persistenceContext.isReady();
		const latest = persistenceContext.mixtureFiles?.findOne(
			{},
			{ sort: { updated: -1 }, reactive: false },
		);
		goto(latest ? `/${latest.id}/edit` : '/new', { replace: true });
	});
</script>

<p>Opening your last mixture...</p>
