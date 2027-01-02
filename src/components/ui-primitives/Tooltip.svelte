<script lang="ts">
	import { Tooltip } from 'bits-ui';
	import type { Snippet } from 'svelte';

	interface Props {
		text: string;
		side?: 'top' | 'bottom';
		id?: string | null;
		disabled?: boolean;
		onclick?: ((event: MouseEvent & { currentTarget: HTMLButtonElement }) => void) | null;
		/** Renders the element that the tooltip describes. Spread the props onto it. */
		trigger: Snippet<[Record<string, unknown>]>;
	}

	let { text, side = 'top', id, disabled, onclick, trigger }: Props = $props();
</script>

<Tooltip.Root>
	<Tooltip.Trigger id={id ?? undefined} {disabled} {onclick}>
		{#snippet child({ props })}
			{@render trigger(props)}
		{/snippet}
	</Tooltip.Trigger>
	<Tooltip.Portal>
		<Tooltip.Content
			{side}
			sideOffset={2}
			collisionPadding={8}
			class="pointer-events-none z-50 rounded-sm bg-gray-800 px-2 py-1 text-sm text-white"
		>
			{text}
			<Tooltip.Arrow class="text-gray-800" />
		</Tooltip.Content>
	</Tooltip.Portal>
</Tooltip.Root>
