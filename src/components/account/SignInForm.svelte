<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { PUBLIC_GOOGLE_CLIENT_ID } from '$app/env/public';
	import { page } from '$app/state';
	import { authClient } from '#lib/account.svelte.js';
	import { authErrorMessage, googleErrorMessage, isCancelled } from '#lib/auth-errors.js';
	import { nextPath, withNext } from '#lib/next-path.js';
	import AccountAction from './AccountAction.svelte';
	import AccountCard from './AccountCard.svelte';
	import AccountField from './AccountField.svelte';
	import AccountMessage from './AccountMessage.svelte';
	import GoogleButton from './GoogleButton.svelte';

	const next = $derived(nextPath(page.url));
	const googleError = page.url.searchParams.get('error');

	let email = $state('');
	let password = $state('');
	let isBusy = $state(false);
	let error = $state(googleError ? googleErrorMessage(googleError) : '');
	const hasPasskeys = 'PublicKeyCredential' in window;

	const lastUsed = {
		email: 'your email and password',
		google: 'Google',
		passkey: 'a passkey',
	}[authClient.getLastUsedLoginMethod() ?? ''];
	const notice = page.url.searchParams.has('reset')
		? 'Your password is changed. Sign in with the new one.'
		: lastUsed && `You used ${lastUsed} last time.`;

	async function run(signIn: () => Promise<{ error: unknown }>) {
		isBusy = true;
		error = '';
		try {
			const result = await signIn();
			if (!result.error) {
				await goto(withNext('/add-passkey', next), { replaceState: true });
			} else if (!isCancelled(result.error)) {
				error = authErrorMessage(result.error);
			}
		} catch (err) {
			error = authErrorMessage(err);
		} finally {
			isBusy = false;
		}
	}

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		void run(() => authClient.signIn.email({ email: email.trim(), password }));
	}

	/** Lists saved passkeys among the browser's suggestions for the email field */
	async function offerPasskeys() {
		if (!(await window.PublicKeyCredential?.isConditionalMediationAvailable?.())) return;
		const result = await authClient.signIn.passkey({ autoFill: true });
		// Nobody picked one, or the button's own prompt took over. Only an answer counts.
		if (result.data) await goto(next, { replaceState: true });
	}

	onMount(async () => {
		const { data } = await authClient.getSession();
		if (data) return goto(next, { replaceState: true });
		await offerPasskeys().catch(() => {}); // The other ways to sign in still work
	});
</script>

<AccountCard title="Sign in">
	<AccountMessage {error} {notice} />
	<form class="flex flex-col gap-4" onsubmit={handleSubmit}>
		<AccountField
			label="Email"
			type="email"
			autocomplete="username webauthn"
			required
			bind:value={email}
		/>
		<AccountField
			label="Password"
			type="password"
			autocomplete="current-password"
			required
			bind:value={password}
		/>
		<AccountAction look="main" type="submit" disabled={isBusy}>Sign in</AccountAction>
		<a href={withNext('/reset-password', next)} class="text-center text-sm underline">
			Forgot your password?
		</a>
	</form>
	{#if PUBLIC_GOOGLE_CLIENT_ID}
		<GoogleButton onError={(message) => (error = message)} />
	{/if}
	{#if hasPasskeys}
		<AccountAction disabled={isBusy} onclick={() => run(() => authClient.signIn.passkey())}>
			Use a passkey
		</AccountAction>
	{/if}
	<p class="text-center text-sm">
		New here? <a href={withNext('/sign-up', next)} class="underline">Create an account</a>
	</p>
</AccountCard>
