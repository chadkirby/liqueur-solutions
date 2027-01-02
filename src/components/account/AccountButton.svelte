<script lang="ts">
	import { page } from '$app/state';
	import { account } from '#lib/account.svelte.js';
	import { forgetPendingMixture } from '#lib/keep-mixture.js';
	import { withNext } from '#lib/next-path.js';

	const here = $derived(page.url.pathname === '/' ? '/mixtures/latest' : page.url.pathname);
</script>

{#if account.user}
	<a
		href="/profile"
		aria-label="Your account"
		title={account.user.email}
		class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-800 text-sm font-semibold uppercase text-white"
	>
		{account.user.email.charAt(0)}
	</a>
{:else}
	<a
		href={withNext('/sign-in', here)}
		onclick={forgetPendingMixture}
		class="flex h-8 shrink-0 items-center rounded-full border border-primary-300 bg-white px-3 text-[13px] text-primary-800"
	>
		Sign in
	</a>
{/if}
