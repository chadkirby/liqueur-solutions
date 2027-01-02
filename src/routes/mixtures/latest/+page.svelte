<script lang="ts">
	// The home screen app starts here, because iOS closes it whenever it needs the memory
	import { getContext, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { PUBLIC_SIGN_IN } from '$app/env/public';
	import { account } from '#lib/account.svelte.js';
	import { CLERK_CONTEXT_KEY, type ClerkContext } from '#lib/contexts.js';
	import { getLastOpened, setLastOpened } from '#lib/last-opened.js';
	import { persistenceContext } from '#lib/persistence.js';
	import { rollbar } from '#lib/rollbar.js';

	const SYNC_WAIT_MS = 4000;

	const { instance: clerk, user } = getContext<ClerkContext>(CLERK_CONTEXT_KEY);
	let isReady = $state(false);
	let doneWaiting = $state(false);
	let error = $state(false);
	let opened = false;

	const latest = $derived.by(() => {
		if (!isReady) return;
		const mixtures = persistenceContext.mixtureFiles;
		return (
			mixtures?.findOne({ id: getLastOpened() }) ?? mixtures?.findOne({}, { sort: { updated: -1 } })
		);
	});
	const isSignedOut = $derived(
		PUBLIC_SIGN_IN === 'better-auth' ? account.isSignedOut : !!$clerk && !$user,
	);

	$effect(() => {
		if (!isReady || opened) return;
		// On a new device the mixtures of someone who is signed in are still to come
		if (!latest && !isSignedOut && !doneWaiting) return;
		opened = true;
		if (latest) setLastOpened(latest.id); // Keeps it from being cleaned up before it opens
		goto(latest ? `/${latest.id}/edit` : '/new', { replace: true });
	});

	onMount(() => {
		persistenceContext.isReady().then(
			() => (isReady = true),
			(e) => {
				console.error('Failed to load the saved mixtures', e);
				rollbar.error('Failed to load the saved mixtures', e);
				error = true;
			},
		);
		const timer = setTimeout(() => (doneWaiting = true), navigator.onLine ? SYNC_WAIT_MS : 0);
		return () => clearTimeout(timer);
	});
</script>

{#if error}
	<!-- Making a new mixture needs the same storage, so it would fail too -->
	<p>
		Your saved mixtures could not be loaded.
		<a href="/mixtures/latest" class="text-blue-600 hover:underline" data-sveltekit-reload>
			Try again
		</a>
	</p>
{:else}
	<p>Opening your last mixture...</p>
{/if}
