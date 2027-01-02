<script lang="ts">
	import { getSpiritType, spiritTypes } from '#lib/ingredient-kind.js';
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import Dropdown from './Dropdown.svelte';

	interface Props {
		componentId: string;
		name: string;
		mixtureStore: MixtureStore;
		/** Called to let someone type a name that isn't in the menu */
		onOther: () => void;
	}

	let { componentId, name, mixtureStore, onOther }: Props = $props();

	const anySpirit = 'spirit';
	const other = 'other';
	let value = $derived.by(() => {
		const trimmed = name.trim().toLowerCase();
		if (!trimmed || trimmed === anySpirit) return anySpirit;
		return getSpiritType(name) ?? other;
	});

	// This only sets the name. The strength is typed, because it differs from bottle to bottle.
	function choose(event: Event & { currentTarget: HTMLSelectElement }) {
		const choice = event.currentTarget.value;
		if (choice === other) {
			// Nothing has changed until a name is typed
			event.currentTarget.value = value;
			onOther();
		} else {
			mixtureStore.updateComponentName(componentId, choice === anySpirit ? '' : choice);
		}
	}
</script>

<Dropdown label="Type of spirit" {value} onchange={choose}>
	{#each [anySpirit, ...spiritTypes] as type}
		<option value={type}>{type}</option>
	{/each}
	<option value={other}>other…</option>
</Dropdown>
