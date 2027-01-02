<script lang="ts">
	import Dropdown from './Dropdown.svelte';
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import {
		citrusJuiceNames,
		getCitrusPrefix,
		makeCitrusPrefix,
		type CitrusJuiceIdPrefix,
		type CitrusJuiceName,
	} from '#lib/ingredients/citrus-ids.js';

	interface Props {
		componentId: string;
		mixtureStore: MixtureStore;
	}

	let { componentId, mixtureStore }: Props = $props();

	let subType = $derived(getCitrusPrefix(componentId) ?? '');
</script>

<Dropdown
	label="Type of citrus"
	value={subType}
	onchange={(e) => {
		mixtureStore.updateCitrusType(componentId, e.currentTarget.value as CitrusJuiceIdPrefix);
	}}
>
	{#each citrusJuiceNames as name}
		{@const value = makeCitrusPrefix(name)}
		<option {value} selected={value === subType}>{name}</option>
	{/each}
</Dropdown>
