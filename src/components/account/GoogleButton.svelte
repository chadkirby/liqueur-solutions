<script lang="ts">
	import { page } from '$app/state';
	import { authClient } from '#lib/account.svelte.js';
	import { authErrorMessage } from '#lib/auth-errors.js';
	import { nextPath, withNext } from '#lib/next-path.js';
	import AccountAction from './AccountAction.svelte';

	interface Props {
		onError: (message: string) => void;
	}

	let { onError }: Props = $props();
	const next = $derived(nextPath(page.url));

	async function handleClick() {
		const { error } = await authClient.signIn.social({
			provider: 'google',
			callbackURL: withNext('/add-passkey', next),
			errorCallbackURL: withNext('/sign-in', next),
		});
		if (error) onError(authErrorMessage(error));
	}
</script>

<AccountAction onclick={handleClick}>Continue with Google</AccountAction>
