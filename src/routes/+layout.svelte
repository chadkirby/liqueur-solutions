<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { Clerk } from '@clerk/clerk-js';
	import { version } from '$app/env';
	import { page, updated } from '$app/state';
	import { PUBLIC_CLERK_PUBLISHABLE_KEY, PUBLIC_SIGN_IN } from '$app/env/public';
	import { writable } from 'svelte/store';
	import { setContext } from 'svelte';
	import { persistenceContext } from '#lib/persistence.js';
	import { getLastOpened, setLastOpened } from '#lib/last-opened.js';
	import { rollbar } from '#lib/rollbar.js';
	import { watchAccount } from '#lib/account.svelte.js';
	import { keepPendingMixture } from '#lib/keep-mixture.js';

	import '../app.css';
	import type { UserResource } from '@clerk/shared/types';
	import { CLERK_CONTEXT_KEY, type ClerkContext } from '#lib/contexts.js';
	// Create two stores: one for the Clerk instance, one for the current user.
	const clerkInstance = writable<Clerk | null>(null);
	const clerkUser = writable<UserResource | null>(null);

	interface Props {
		children?: Snippet;
	}

	let { children }: Props = $props();
	console.log('Clerk layout');
	// Make them available to all descendants via context
	setContext<ClerkContext>(CLERK_CONTEXT_KEY, { instance: clerkInstance, user: clerkUser });

	function report(message: string) {
		return (e: unknown) => {
			console.error(message, e);
			rollbar.error(message, e instanceof Error ? e : new Error(String(e)));
		};
	}

	function removeTempFiles() {
		return persistenceContext
			// Until a page with a mixture opens, the last one may be about to, so keep that
			.removeTempFiles(() => page.params.id ?? getLastOpened())
			.catch(report('Failed to delete old mixtures'));
	}

	$effect(() => {
		if (page.route.id === '/[id]/edit' && page.params.id) setLastOpened(page.params.id);
	});

	// The home screen app has no reload button, so move to a new version when someone returns to it.
	// SvelteKit looks for one each time the app comes back into view.
	$effect(() => {
		if (!updated.current || !matchMedia('(display-mode: standalone)').matches) return;
		// On a slow connection the reload can open the old version again, so try only once
		if (sessionStorage.getItem('reloadedFrom') === version) return;
		sessionStorage.setItem('reloadedFrom', version);
		location.reload();
	});

	async function startSync() {
		await persistenceContext.startSync();
		await removeTempFiles();
		await persistenceContext.sendUnsentIngredients();
	}

	onMount(() => {
		if (PUBLIC_SIGN_IN === 'better-auth') {
			const stopWatching = watchAccount((user) => {
				if (user) {
					keepPendingMixture()
						.catch(report('Failed to keep a mixture after signing in'))
						.then(startSync)
						.catch(report('Failed to start syncing'));
				} else {
					persistenceContext.stopSync();
					removeTempFiles();
				}
			});
			return () => {
				stopWatching();
				persistenceContext.dispose();
			};
		}

		console.log('Clerk mount');
		// Instantiate Clerk on first mount
		const clerk = new Clerk(PUBLIC_CLERK_PUBLISHABLE_KEY);

		let unsubscribeFromClerk: () => void;
		// Clerk's sign-in and profile screens are a separate package, loaded only in the browser
		const loadClerk = async () => {
			const ui = await import('@clerk/ui/entry').catch(
				// Without the screens, someone who is already signed in can still sync
				report('Failed to load the sign-in screens'),
			);
			await clerk.load({ ui: { ClerkUI: ui?.ClerkUI }, appearance: { theme: 'simple' } });
			console.log('Clerk loaded');
			// Push Clerk instance & initial user onto our stores
			clerkInstance.set(clerk);
			clerkUser.set(clerk.user ?? null);

			// Listen for any future sign-in / sign-out events
			unsubscribeFromClerk = clerk.addListener(({ user }) => {
				clerkUser.set(user ?? null);
				if (user) {
					console.log('User signed in:', user.id);
					startSync().catch(report('Failed to start syncing'));
				} else {
					persistenceContext.stopSync();
					removeTempFiles();
				}
			});
		};
		loadClerk().catch(report('Failed to load Clerk'));

		// Clean up when this layout is unmounted
		return () => {
			if (unsubscribeFromClerk) {
				unsubscribeFromClerk();
			}
			persistenceContext.dispose();
		};
	});
</script>

{@render children?.()}
