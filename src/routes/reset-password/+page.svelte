<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { account, authClient } from '#lib/account.svelte.js';
	import { authErrorMessage } from '#lib/auth-errors.js';
	import { nextPath, withNext } from '#lib/next-path.js';
	import { MIN_PASSWORD_LENGTH } from '#lib/password-policy.js';
	import AccountAction from '../../components/account/AccountAction.svelte';
	import AccountCard from '../../components/account/AccountCard.svelte';
	import AccountField from '../../components/account/AccountField.svelte';
	import AccountMessage from '../../components/account/AccountMessage.svelte';

	let step = $state<'email' | 'code'>('email');
	let email = $state(account.user?.email ?? '');
	let code = $state('');
	let password = $state('');
	let isBusy = $state(false);
	let error = $state('');

	async function run(request: () => Promise<{ error: unknown }>, onSuccess: () => unknown) {
		isBusy = true;
		error = '';
		try {
			const result = await request();
			if (result.error) error = authErrorMessage(result.error);
			else await onSuccess();
		} catch (err) {
			error = authErrorMessage(err);
		} finally {
			isBusy = false;
		}
	}

	function sendCode(event: SubmitEvent) {
		event.preventDefault();
		void run(
			() => authClient.emailOtp.requestPasswordReset({ email: email.trim() }),
			() => (step = 'code'),
		);
	}

	function setPassword(event: SubmitEvent) {
		event.preventDefault();
		const otp = code.replace(/\D/g, '');
		void run(
			() => authClient.emailOtp.resetPassword({ email: email.trim(), otp, password }),
			async () => {
				await authClient.signOut(); // A reset ends every session, so forget this one
				await goto(`${withNext('/sign-in', nextPath(page.url))}&reset`, { replaceState: true });
			},
		);
	}
</script>

<AccountCard title="Set a new password">
	<AccountMessage
		{error}
		notice={step === 'code' ? `If ${email} has an account, we sent it a six-digit code.` : ''}
	/>
	{#if step === 'email'}
		<p class="text-sm">We’ll email you a code to set a new password with.</p>
		<form class="flex flex-col gap-4" onsubmit={sendCode}>
			<AccountField
				label="Email"
				type="email"
				autocomplete="username"
				required
				bind:value={email}
			/>
			<AccountAction look="main" type="submit" disabled={isBusy}>Email me a code</AccountAction>
		</form>
	{:else}
		<form class="flex flex-col gap-4" onsubmit={setPassword}>
			<AccountField
				label="Code"
				inputmode="numeric"
				autocomplete="one-time-code"
				required
				bind:value={code}
			/>
			<AccountField
				label="New password"
				type="password"
				autocomplete="new-password"
				minlength={MIN_PASSWORD_LENGTH}
				hint="At least {MIN_PASSWORD_LENGTH} characters"
				required
				bind:value={password}
			/>
			<AccountAction look="main" type="submit" disabled={isBusy}>Set password</AccountAction>
		</form>
		<AccountAction onclick={() => (step = 'email')}>Send another code</AccountAction>
	{/if}
</AccountCard>
