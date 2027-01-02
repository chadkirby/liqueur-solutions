<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	interface Props extends HTMLInputAttributes {
		label: string;
		value: string;
		hint?: string;
	}

	let { label, value = $bindable(), hint, ...rest }: Props = $props();
</script>

<!-- Safari on iPhones zooms in on fields with text smaller than 16px -->
<label class="flex flex-col gap-1 text-sm font-medium">
	{label}
	<input
		{...rest}
		bind:value
		class="h-10 w-full rounded-md border border-primary-300 px-3 text-base font-normal text-primary-900 focus:border-primary-500 focus:ring-2 focus:ring-blue-200"
	/>
	{#if hint}<span class="font-normal text-primary-600">{hint}</span>{/if}
</label>
