<!-- What the whole mixture comes to, in a column of its own on wide screens -->
<script lang="ts">
	import { isAcidId, isSweetenerId } from '#lib/ingredients/substances.js';
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import type { Snippet } from 'svelte';
	import AltUnitValue from './AltUnitValue.svelte';
	import AuthButtons from './AuthButtons.svelte';
	import AbvSpinner from './displays/AbvSpinner.svelte';
	import BrixSpinner from './displays/BrixSpinner.svelte';
	import PhSpinner from './displays/PHSpinner.svelte';
	import VolumeSpinner from './displays/VolumeSpinner.svelte';
	import ReadOnlyValue from './ReadOnlyValue.svelte';
	import SubstanceTable from './SubstanceTable.svelte';

	let { mixtureStore }: { mixtureStore: MixtureStore } = $props();

	let mixture = $derived(mixtureStore.mixture);
	let target = $derived({ mixtureStore, ingredientId: mixture.id });
	let hasAlcohol = $derived(mixture.substances.some((s) => s.substanceId === 'ethanol'));
	let hasSweetener = $derived(mixture.substances.some((s) => isSweetenerId(s.substanceId)));
	let hasAcid = $derived(mixture.substances.some((s) => isAcidId(s.substanceId)));
</script>

{#snippet line(name: string, testId: string, value: Snippet | null)}
	<div class="flex min-h-8 items-center justify-between gap-3" data-testid={testId}>
		<span class="text-sm text-primary-700">{name}</span>
		{#if value}
			<div class="flex w-28 justify-end">{@render value()}</div>
		{:else}
			<span class="text-primary-400" title={`This mixture has no ${name}`}>–</span>
		{/if}
	</div>
{/snippet}

{#snippet volume()}
	<VolumeSpinner {...target} volume={mixture.volume} label="Total volume" />
{/snippet}
{#snippet abv()}
	<AbvSpinner {...target} abv={mixture.abv} label="Total ABV" />
{/snippet}
{#snippet sweetness()}
	<BrixSpinner {...target} brix={mixture.brix} label="Total sweetness" />
{/snippet}
{#snippet pH()}
	<PhSpinner {...target} pH={mixture.pH} label="Total pH" />
{/snippet}
{#snippet mass()}
	<AltUnitValue value={mixture.mass} type="mass" />
{/snippet}
{#snippet calories()}
	<ReadOnlyValue values={[mixture.getKcal(mixture.mass)]} formatOptions={[{ unit: 'kcal' }]} />
{/snippet}
{#snippet otherVolume()}
	<AltUnitValue value={mixture.volume} type="volume" startAt="fl_oz" />
{/snippet}
{#snippet strength()}
	<AltUnitValue value={mixture.abv} type="abv" startAt="proof" />
{/snippet}

<aside
	aria-label="Totals"
	class="sticky top-0 h-dvh overflow-y-auto border-l border-primary-200 bg-white px-3.5 pb-6"
	data-testid="mixture-totals"
>
	<div class="flex h-11 items-center justify-between">
		<h2 class="text-[17px] font-bold text-primary-900">Totals</h2>
		<AuthButtons />
	</div>
	<div class="mb-5 mt-2 flex flex-col gap-2">
		{@render line('Volume', 'volume-detail', volume)}
		{@render line('ABV', 'abv-detail', hasAlcohol ? abv : null)}
		{@render line('Sweetness', 'brix-detail', hasSweetener ? sweetness : null)}
		{@render line('pH', 'ph-detail', hasAcid ? pH : null)}
		{@render line('Mass', 'mass-detail', mass)}
		{@render line('Calories', 'cal-detail', calories)}
		{@render line('Volume, US units', 'alt-volume', otherVolume)}
		{#if hasAlcohol}
			{@render line('Strength', 'proof', strength)}
		{/if}
	</div>
	<SubstanceTable {mixture} stacked />
</aside>
