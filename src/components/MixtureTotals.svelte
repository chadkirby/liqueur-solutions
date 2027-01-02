<script lang="ts" module>
	import Cal from './displays/Cal.svelte';
	import BrixDetails from './displays/BrixDetails.svelte';
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import MassDetails from './displays/MassDetails.svelte';
	import VolumeDetails from './displays/VolumeDetails.svelte';
	import { isEmptyMixture, Mixture } from '#lib/mixture.js';
	import PhDetails from './displays/PHDetails.svelte';
	import AbvDetails from './displays/AbvDetails.svelte';
	import { isAcidId, isSweetenerId } from '#lib/ingredients/substances.js';

	export { ingredientTotals };
</script>

{#snippet ingredientTotals(mixtureStore: MixtureStore, mixture: Mixture)}
	{@const isEmpty = isEmptyMixture(mixture)}
	{@const id = mixture.id}
	{@const mass = isEmpty ? 0 : mixtureStore.get('mass', id)}
	{@const volume = isEmpty ? 0 : mixtureStore.get('volume', id)}
	<!-- TOTALS -->
	<VolumeDetails {mixtureStore} ingredientId={id} component={mixture} {volume} readonly={true} />
	<MassDetails {mixtureStore} ingredientId={id} ingredientItem={mixture} {mass} readonly={true} />
	{#if mixture.eachSubstance().some(({ substanceId }) => substanceId === 'ethanol')}
		<AbvDetails {mixtureStore} ingredientId={id} ingredientItem={mixture} {mass} readonly={true} />
	{/if}
	{#if mixture.eachSubstance().some(({ substanceId }) => isSweetenerId(substanceId))}
		<BrixDetails {mixtureStore} ingredientId={id} ingredientItem={mixture} {mass} readonly={true} />
	{/if}
	{#if mixture.eachSubstance().some(({ substanceId }) => isAcidId(substanceId))}
		<PhDetails {mixtureStore} ingredientId={id} ingredientItem={mixture} {mass} readonly={true} />
	{/if}
	<Cal {mixtureStore} ingredientId={id} ingredientItem={mixture} {mass} readonly={true} />
{/snippet}
