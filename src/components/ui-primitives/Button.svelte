<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { SvelteHTMLElements } from 'svelte/elements';
	import Tooltip from './Tooltip.svelte';

	type HTMLProps = SvelteHTMLElements['button'];
	type Props = {
		children: Snippet;
		isActive?: boolean;
		tooltip?: string;
		tooltipSide?: 'top' | 'bottom';
	} & HTMLProps;
	let {
		children,
		class: classProp,
		id,
		isActive,
		disabled,
		tooltip,
		tooltipSide,
		...handlers
	}: Props = $props();
</script>

{#snippet button(props: Record<string, unknown>)}
	<button
		type="button"
		{id}
		{...handlers}
		{...props}
		{disabled}
		class={[
			'text-center',
			'ls-rounded-box',
			'font-medium',
			'items-center',
			'justify-center',
			'flex',
			'flex-row',
			'gap-1',
			isActive && 'bg-primary-200!',
			disabled && 'opacity-50 cursor-not-allowed',
			classProp,
		]}
	>
		{@render children()}
	</button>
{/snippet}

{#if tooltip}
	<Tooltip text={tooltip} side={tooltipSide} {id} onclick={handlers.onclick} trigger={button} />
{:else}
	{@render button({})}
{/if}
