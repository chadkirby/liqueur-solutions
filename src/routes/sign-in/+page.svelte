<script lang="ts">
	import { PUBLIC_SIGN_IN } from '$app/env/public';
	import ClerkSignIn from '../../components/ClerkSignIn.svelte';
	import SignInForm from '../../components/account/SignInForm.svelte';

	let { data }: { data: { next: string } } = $props();
</script>

{#if PUBLIC_SIGN_IN === 'better-auth'}
	<SignInForm />
{:else}
	<ClerkSignIn {data} />
{/if}
