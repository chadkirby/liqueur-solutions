<script lang="ts">
	import { getContext } from 'svelte';
	import { PUBLIC_SIGN_IN } from '$app/env/public';
	import { CLERK_CONTEXT_KEY, type ClerkContext } from '#lib/contexts.js';
	import AccountButton from './account/AccountButton.svelte';

	// Get Clerk stores from context
	const clerkStores = getContext<ClerkContext>(CLERK_CONTEXT_KEY);
	const clerkInstance = clerkStores.instance;
	const clerkUser = clerkStores.user;

	function handleSignIn() {
		$clerkInstance?.openSignIn({});
	}

	function handleOpenUserProfile() {
		$clerkInstance?.openUserProfile({});
	}

	function handleSignOut() {
		$clerkInstance?.signOut({ redirectUrl: window.location.href });
	}

	let isUserDropdownOpen = $state(false);

	function toggleUserDropdown() {
		isUserDropdownOpen = !isUserDropdownOpen;
	}

	function closeUserDropdown() {
		isUserDropdownOpen = false;
	}
</script>

<!-- Auth Buttons UI -->
{#if PUBLIC_SIGN_IN === 'better-auth'}
	<AccountButton />
{:else if $clerkUser}
	<div class="flex items-center gap-x-2 relative">
		<!-- User Button with Dropdown -->
		<button
			onclick={toggleUserDropdown}
			class="rounded-full w-8 h-8 overflow-hidden focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
			aria-label="User menu"
		>
			{#if $clerkUser.imageUrl}
				<img src={$clerkUser.imageUrl} alt="User profile" class="w-full h-full object-cover" />
			{:else}
				<span
					class="flex items-center justify-center w-full h-full bg-gray-300 text-gray-600 text-xs font-semibold"
				>
					{$clerkUser.firstName?.charAt(0)}{$clerkUser.lastName?.charAt(0)}
				</span>
			{/if}
		</button>

		{#if isUserDropdownOpen}
			<!-- Backdrop to close dropdown when clicking outside -->
			<div
				class="fixed inset-0 z-10"
				onclick={closeUserDropdown}
				onkeydown={(e) => e.key === 'Escape' && closeUserDropdown()}
				role="button"
				tabindex="-1"
				aria-label="Close user menu"
			></div>

			<!-- Dropdown Panel -->
			<div
				class="absolute right-0 top-10 z-20 w-48 bg-white rounded-md shadow-lg border border-gray-200 py-1"
				role="menu"
				aria-orientation="vertical"
			>
				<button
					onclick={handleOpenUserProfile}
					class="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 focus:outline-hidden focus:bg-gray-100"
					role="menuitem"
				>
					Show Profile
				</button>
				<button
					onclick={handleSignOut}
					class="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 focus:outline-hidden focus:bg-gray-100"
					role="menuitem"
				>
					Sign Out
				</button>
			</div>
		{/if}
	</div>
{:else}
	<!-- The sign-in window also has a link to sign up -->
	<button
		onclick={handleSignIn}
		class="h-8 shrink-0 rounded-full border border-primary-300 bg-white px-3 text-[13px] text-primary-800"
	>
		Sign in
	</button>
{/if}
