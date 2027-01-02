<script lang="ts">
	import { PUBLIC_SIGN_IN } from '$app/env/public';
	import ClerkSignUp from '../../components/ClerkSignUp.svelte';
	import SignUpForm from '../../components/account/SignUpForm.svelte';

	let { data }: { data: { next: string } } = $props();
</script>

{#if PUBLIC_SIGN_IN === 'better-auth'}
	<SignUpForm />
{:else}
	<ClerkSignUp {data} />
{/if}
