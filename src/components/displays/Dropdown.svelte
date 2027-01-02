<script lang="ts">
	import { ChevronDownOutline } from 'flowbite-svelte-icons';
	import type { Snippet } from 'svelte';
	import type { ChangeEventHandler } from 'svelte/elements';

	interface Props {
		children: Snippet;
		/** What the menu is for, for screen readers */
		label: string;
		value: string;
		onchange: ChangeEventHandler<HTMLSelectElement>;
	}

	let { children, label, value, onchange }: Props = $props();
</script>

<div class="relative">
	<select
		aria-label={label}
		class="ls-rounded-box h-8 w-full appearance-none truncate bg-primary-100 pl-1.5 pr-5 min-[360px]:pl-2 min-[360px]:pr-6"
		{value}
		{onchange}
	>
		{@render children()}
	</select>
	<ChevronDownOutline
		class="pointer-events-none absolute right-0.5 min-[360px]:right-1 top-1/2 h-5 w-5 -translate-y-1/2 text-primary-600"
	/>
</div>
