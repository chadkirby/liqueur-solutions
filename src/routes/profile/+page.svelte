<script lang="ts">
	import { PUBLIC_SIGN_IN } from '$app/env/public';
	import AccountSettings from '../../components/account/AccountSettings.svelte';
	import UserProfile from '../../components/UserProfile.svelte';
</script>

{#if PUBLIC_SIGN_IN === 'better-auth'}
	<AccountSettings />
{:else}
	<UserProfile />
{/if}
