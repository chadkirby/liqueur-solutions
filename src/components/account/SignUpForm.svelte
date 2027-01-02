<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { PUBLIC_GOOGLE_CLIENT_ID } from '$app/env/public';
	import { page } from '$app/state';
	import { authClient } from '#lib/account.svelte.js';
	import { authErrorMessage } from '#lib/auth-errors.js';
	import { pendingMixtureName } from '#lib/keep-mixture.js';
	import { nextPath, withNext } from '#lib/next-path.js';
	import { MIN_PASSWORD_LENGTH } from '#lib/password-policy.js';
	import AccountAction from './AccountAction.svelte';
	import AccountCard from './AccountCard.svelte';
	import AccountField from './AccountField.svelte';
	import AccountMessage from './AccountMessage.svelte';
	import GoogleButton from './GoogleButton.svelte';

	const next = $derived(nextPath(page.url));

	let email = $state('');
	let password = $state('');
	let isBusy = $state(false);
	let error = $state('');
	let mixtureName = $state<string>();

	onMount(async () => {
		mixtureName = await pendingMixtureName();
	});

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		isBusy = true;
		error = '';
		try {
			// Better Auth wants a name, but nothing in the app shows one, so don't ask
			const result = await authClient.signUp.email({ email: email.trim(), password, name: '' });
			if (result.error) error = authErrorMessage(result.error);
			else await goto(withNext('/add-passkey', next), { replaceState: true });
		} catch (err) {
			error = authErrorMessage(err);
		} finally {
			isBusy = false;
		}
	}
</script>

<AccountCard title={mixtureName ? 'Create an account to keep this' : 'Create an account'}>
	<p class="text-sm">
		{#if mixtureName}
			“{mixtureName}” will be saved to your account, so you can open it on any device.
		{:else}
			Keep your mixtures and open them on any device.
		{/if}
	</p>
	<AccountMessage {error} />
	<form class="flex flex-col gap-4" onsubmit={handleSubmit}>
		<AccountField label="Email" type="email" autocomplete="username" required bind:value={email} />
		<AccountField
			label="Password"
			type="password"
			autocomplete="new-password"
			minlength={MIN_PASSWORD_LENGTH}
			hint="At least {MIN_PASSWORD_LENGTH} characters"
			required
			bind:value={password}
		/>
		<AccountAction look="main" type="submit" disabled={isBusy}>Create account</AccountAction>
	</form>
	{#if PUBLIC_GOOGLE_CLIENT_ID}
		<GoogleButton onError={(message) => (error = message)} />
	{/if}
	<p class="text-center text-sm">
		Already have an account? <a href={withNext('/sign-in', next)} class="underline">Sign in</a>
	</p>
</AccountCard>
