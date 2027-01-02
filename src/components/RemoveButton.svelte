<script lang="ts">
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import { CircleMinusSolid } from 'flowbite-svelte-icons';
	import Tooltip from './ui-primitives/Tooltip.svelte';

	interface Props {
		componentId: string;
		name: string;
		mixtureStore: MixtureStore;
		onRemove?: () => void;
	}

	let { componentId, name, mixtureStore, onRemove }: Props = $props();

	function removeComponent(e: Event) {
		e.preventDefault();
		e.stopPropagation();
		mixtureStore.removeIngredient(componentId);
		if (onRemove) onRemove();
	}
</script>

<Tooltip text={`Remove ${name}`} onclick={removeComponent}>
	{#snippet trigger(props)}
		<button
			{...props}
			type="button"
			class="h-4"
			aria-label={`Remove ${name}`}
			data-testid="remove-button"
		>
			<CircleMinusSolid size="sm" />
		</button>
	{/snippet}
</Tooltip>
