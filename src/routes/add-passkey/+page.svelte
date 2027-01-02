<!--
	Everyone lands here right after signing in. It offers a passkey once on each device that can make
	one, to people who don't have any, and sends everyone else on.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { authClient } from '#lib/account.svelte.js';
	import { authErrorMessage, isCancelled } from '#lib/auth-errors.js';
	import { nextPath } from '#lib/next-path.js';
	import AccountAction from '../../components/account/AccountAction.svelte';
	import AccountCard from '../../components/account/AccountCard.svelte';
	import AccountMessage from '../../components/account/AccountMessage.svelte';

	const OFFERED_KEY = 'passkey-offered';

	let isOffering = $state(false);
	let isBusy = $state(false);
	let error = $state('');

	const moveOn = () => goto(nextPath(page.url), { replaceState: true });

	async function shouldOffer() {
		if (localStorage.getItem(OFFERED_KEY)) return false;
		const canMake =
			await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.();
		if (!canMake) return false;
		const { data } = await authClient.passkey.listUserPasskeys();
		return data?.length === 0; // No data means they aren't signed in
	}

	onMount(async () => {
		isOffering = await shouldOffer().catch(() => false);
		if (!isOffering) return moveOn();
		localStorage.setItem(OFFERED_KEY, 'yes');
	});

	async function addPasskey() {
		isBusy = true;
		error = '';
		const result = await authClient.passkey.addPasskey().catch((err) => ({ error: err }));
		isBusy = false;
		if (!result?.error) await moveOn();
		else if (!isCancelled(result.error)) error = authErrorMessage(result.error);
	}
</script>

{#if isOffering}
	<AccountCard title="Skip the password next time?">
		<p class="text-sm">
			With a passkey, you sign in with your face, fingerprint or screen lock. Your password still
			works too.
		</p>
		<AccountMessage {error} />
		<AccountAction look="main" disabled={isBusy} onclick={addPasskey}>Add a passkey</AccountAction>
		<AccountAction onclick={moveOn}>Not now</AccountAction>
	</AccountCard>
{/if}
