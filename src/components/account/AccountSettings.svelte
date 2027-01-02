<script lang="ts">
	import { onMount } from 'svelte';
	import { account, authClient } from '#lib/account.svelte.js';
	import { authErrorMessage, isCancelled } from '#lib/auth-errors.js';
	import { MIN_PASSWORD_LENGTH } from '#lib/password-policy.js';
	import { persistenceContext } from '#lib/persistence.js';
	import AccountAction from './AccountAction.svelte';
	import AccountCard from './AccountCard.svelte';
	import AccountField from './AccountField.svelte';
	import AccountMessage from './AccountMessage.svelte';

	type Passkey = NonNullable<
		Awaited<ReturnType<typeof authClient.passkey.listUserPasskeys>>['data']
	>[number];

	let open = $state<'password' | 'delete'>();
	let hasPassword = $state<boolean>();
	let passkeys = $state<Passkey[]>([]);
	let currentPassword = $state('');
	let newPassword = $state('');
	let isBusy = $state(false);
	let error = $state('');
	let notice = $state('');

	async function loadPasskeys() {
		const { data } = await authClient.passkey.listUserPasskeys();
		if (data) passkeys = data;
	}

	onMount(async () => {
		try {
			const [accounts] = await Promise.all([authClient.listAccounts(), loadPasskeys()]);
			hasPassword = accounts.data?.some(({ providerId }) => providerId === 'credential');
		} catch (err) {
			error = authErrorMessage(err);
		}
	});

	async function run(
		request: () => Promise<{ error: unknown } | undefined>,
		onSuccess: () => unknown,
	) {
		isBusy = true;
		error = notice = '';
		try {
			const result = await request();
			if (!result?.error) await onSuccess();
			else if (!isCancelled(result.error)) error = authErrorMessage(result.error);
		} catch (err) {
			error = authErrorMessage(err);
		} finally {
			isBusy = false;
		}
	}

	function show(section: typeof open) {
		open = open === section ? undefined : section;
		currentPassword = newPassword = error = notice = '';
	}

	function changePassword(event: SubmitEvent) {
		event.preventDefault();
		void run(
			() => authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true }),
			() => {
				show(undefined);
				notice = 'Your password is changed, and your other devices are signed out.';
			},
		);
	}

	function deleteAccount(event: SubmitEvent) {
		event.preventDefault();
		void run(
			() => authClient.deleteUser(hasPassword ? { password: currentPassword } : {}),
			async () => {
				await persistenceContext.deleteEverything();
				window.location.href = '/';
			},
		);
	}

	const addedOn = ({ createdAt }: Passkey) =>
		new Date(createdAt).toLocaleDateString(navigator.language, { dateStyle: 'medium' });
</script>

<AccountCard title="Your account">
	<AccountMessage {error} {notice} />
	{#if account.user}
		<p class="text-sm">Signed in as <strong>{account.user.email}</strong></p>
		<a href="/mixtures/latest" class="text-sm underline">Back to mixtures</a>

		<section class="flex flex-col gap-2">
			<h2 class="font-semibold">Passkeys</h2>
			{#each passkeys as passkey (passkey.id)}
				<div class="flex items-center justify-between gap-2 text-sm">
					<span>{passkey.name || 'Passkey'}, added {addedOn(passkey)}</span>
					<button
						type="button"
						class="underline"
						disabled={isBusy}
						onclick={() =>
							run(() => authClient.passkey.deletePasskey({ id: passkey.id }), loadPasskeys)
						}
					>
						Remove
					</button>
				</div>
			{:else}
				<p class="text-sm">Sign in with your face, fingerprint or screen lock.</p>
			{/each}
			<AccountAction
				disabled={isBusy}
				onclick={() => run(() => authClient.passkey.addPasskey(), loadPasskeys)}
			>
				Add a passkey
			</AccountAction>
		</section>

		<section class="flex flex-col gap-2">
			<h2 class="font-semibold">Password</h2>
			{#if hasPassword === false}
				<a href="/reset-password?next=/profile" class="text-sm underline">Set a password</a>
			{:else}
				<AccountAction aria-expanded={open === 'password'} onclick={() => show('password')}>
					Change password
				</AccountAction>
			{/if}
			{#if open === 'password'}
				<form class="flex flex-col gap-4" onsubmit={changePassword}>
					<input type="hidden" autocomplete="username" value={account.user.email} />
					<AccountField
						label="Current password"
						type="password"
						autocomplete="current-password"
						required
						bind:value={currentPassword}
					/>
					<AccountField
						label="New password"
						type="password"
						autocomplete="new-password"
						minlength={MIN_PASSWORD_LENGTH}
						hint="At least {MIN_PASSWORD_LENGTH} characters"
						required
						bind:value={newPassword}
					/>
					<AccountAction look="main" type="submit" disabled={isBusy}>Save password</AccountAction>
				</form>
			{/if}
		</section>

		<section class="flex flex-col gap-2 border-t border-primary-200 pt-4">
			<AccountAction
				disabled={isBusy}
				onclick={() =>
					run(
						() => authClient.signOut(),
						() => {},
					)
				}
			>
				Sign out
			</AccountAction>
			<AccountAction look="danger" aria-expanded={open === 'delete'} onclick={() => show('delete')}>
				Delete account
			</AccountAction>
			{#if open === 'delete'}
				<form class="flex flex-col gap-4" onsubmit={deleteAccount}>
					<p class="text-sm">
						This deletes your account and the mixtures in it, and clears the mixtures from this
						device. You can’t undo it.
					</p>
					{#if hasPassword}
						<AccountField
							label="Password"
							type="password"
							autocomplete="current-password"
							required
							bind:value={currentPassword}
						/>
					{/if}
					<AccountAction look="danger" type="submit" disabled={isBusy}>
						Delete my account and mixtures
					</AccountAction>
				</form>
			{/if}
		</section>
	{:else}
		<p class="text-sm">You’re signed out.</p>
		<a href="/sign-in?next=/profile" class="text-sm underline">Sign in</a>
		<a href="/new" class="text-sm underline">Make a mixture</a>
	{/if}
</AccountCard>
