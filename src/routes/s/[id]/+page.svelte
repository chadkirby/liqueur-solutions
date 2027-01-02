<script lang="ts">
	// A short link to a copy of a mixture. Opening it makes a mixture of your own from the copy.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { persistenceContext } from '#lib/persistence.js';
	import { loadShare } from '#lib/share.js';
	import { generateStorageId } from '#lib/storage-id.js';

	let problem = $state<'not-found' | 'failed' | null>(null);

	onMount(async () => {
		try {
			const share = await loadShare(page.params.id!);
			if (!share) {
				problem = 'not-found';
				return;
			}
			const id = generateStorageId();
			await persistenceContext.createMx({ id, ...share, starred: false });
			await goto(`/${id}/edit`, { replace: true });
		} catch (error) {
			console.error('Failed to open a shared mixture:', error);
			problem = 'failed';
		}
	});
</script>

{#if problem}
	<div class="p-4">
		{#if problem === 'not-found'}
			<p>This link doesn’t lead to a mixture. Check that all of it was copied.</p>
		{:else}
			<p>The shared mixture couldn’t be opened.</p>
			<p>
				<a href={page.url.pathname} class="text-blue-600 hover:underline" data-sveltekit-reload>
					Try again
				</a>
			</p>
		{/if}
		<p>
			<a href="/mixtures/latest" class="text-blue-600 hover:underline">Open your last mixture</a>
		</p>
	</div>
{:else}
	<p>Opening the shared mixture...</p>
{/if}
