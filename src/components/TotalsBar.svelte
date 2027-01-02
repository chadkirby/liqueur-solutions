<!-- What the whole mixture comes to. It stays in place while the ingredients scroll under it. -->
<script lang="ts">
	import { isAcidId, isSweetenerId } from '#lib/ingredients/substances.js';
	import type { MixtureStore } from '#lib/mixture-store.svelte.js';
	import type { Mixture } from '#lib/mixture.js';
	import { Collapsible } from 'bits-ui';
	import type { Snippet } from 'svelte';
	import { slide } from 'svelte/transition';
	import AltUnitValue from './AltUnitValue.svelte';
	import AbvSpinner from './displays/AbvSpinner.svelte';
	import BrixSpinner from './displays/BrixSpinner.svelte';
	import Cal from './displays/Cal.svelte';
	import MassDetails from './displays/MassDetails.svelte';
	import PhSpinner from './displays/PHSpinner.svelte';
	import VolumeSpinner from './displays/VolumeSpinner.svelte';
	import RowArrow from './RowArrow.svelte';
	import Helper from './ui-primitives/Helper.svelte';

	interface Props {
		mixtureStore: MixtureStore;
		mixture: Mixture;
	}

	let { mixtureStore, mixture }: Props = $props();

	let id = $derived(mixture.id);
	let hasAlcohol = $derived(mixture.substances.some((s) => s.substanceId === 'ethanol'));
	let hasSweetener = $derived(mixture.substances.some((s) => isSweetenerId(s.substanceId)));
	let hasAcid = $derived(mixture.substances.some((s) => isAcidId(s.substanceId)));
</script>

{#snippet total(name: string, testId: string, field: Snippet | null)}
	<div class="min-w-0" data-testid={testId}>
		<div class="text-[11.5px] leading-3.5 text-primary-300">{name}</div>
		{#if field}
			{@render field()}
		{:else}
			<div class="text-primary-400" title={`This mixture has no ${name}`}>–</div>
		{/if}
	</div>
{/snippet}

{#snippet volumeField()}
	<VolumeSpinner
		{mixtureStore}
		ingredientId={id}
		volume={mixture.volume}
		label="Total volume"
		variant="bar"
	/>
{/snippet}
{#snippet abvField()}
	<AbvSpinner {mixtureStore} ingredientId={id} abv={mixture.abv} label="Total ABV" variant="bar" />
{/snippet}
{#snippet brixField()}
	<BrixSpinner
		{mixtureStore}
		ingredientId={id}
		brix={mixture.brix}
		label="Total sweetness"
		variant="bar"
	/>
{/snippet}
{#snippet pHField()}
	<PhSpinner {mixtureStore} ingredientId={id} pH={mixture.pH} label="Total pH" variant="bar" />
{/snippet}

{#snippet substanceTable()}
	<table class={['totals-substance-map', 'w-full', 'text-primary-600']}>
		<thead>
			<tr class={['text-right', 'text-xs', 'sm:text-sm', 'font-semibold']}>
				<th class="text-left pl-2">Substance</th>
				<th>Mass</th>
				<th>Mass%</th>
				<th>Vol</th>
				<th class="pr-2">Vol%</th>
			</tr>
		</thead>
		<tbody>
			{#each mixture.makeSubstanceMap(true) as [substanceId, { mass, item }]}
				{@const volume = item.getVolume(mass)}
				{@const massPct = (mass / mixture.mass) * 100}
				{@const volumePct = (volume / mixture.volume) * 100}
				{@const tdClass = [
					'pt-2',
					'pl-1.5',
					'text-right',
					'font-mono',
					'text-[11px]',
					'sm:text-sm',
				]}
				<tr class={['border-t', 'border-primary-300']}>
					<td class={['font-sans!', 'text-left!', 'pl-2', 'text-sm']}>{substanceId}</td>
					<td class={tdClass}>{mass.toFixed(1)}<span>g</span></td>
					{#if massPct >= 0.1}
						<td class={tdClass}>{massPct.toFixed(1)}<span>%</span></td>
					{:else}
						<td class={tdClass}>{(massPct * 10000).toFixed(0)}<span>ppm</span></td>
					{/if}
					<td class={tdClass}>{volume.toFixed(1)}<span>ml</span></td>
					{#if volumePct >= 0.1}
						<td class={[tdClass, 'pr-2']}>{volumePct.toFixed(1)}<span>%</span></td>
					{:else}
						<td class={[tdClass, 'pr-2']}>{(volumePct * 10000).toFixed(0)}<span>ppm</span></td>
					{/if}
				</tr>
			{/each}
		</tbody>
	</table>
{/snippet}

<Collapsible.Root class="group" data-testid="mixture-totals">
	<div
		class="grid grid-cols-[1fr_1fr_1fr_0.8fr_18px] items-center gap-x-2 bg-primary-800 py-1.5 pl-3 pr-2.5 text-white"
	>
		{@render total('Volume', 'volume-detail', volumeField)}
		{@render total('ABV', 'abv-detail', hasAlcohol ? abvField : null)}
		{@render total('Sweetness', 'brix-detail', hasSweetener ? brixField : null)}
		{@render total('pH', 'ph-detail', hasAcid ? pHField : null)}
		<Collapsible.Trigger
			aria-label="Details of Totals"
			class="-my-1.5 -ml-3 -mr-2.5 flex items-center justify-center self-stretch"
		>
			<RowArrow />
		</Collapsible.Trigger>
	</div>
	<Collapsible.Content forceMount>
		{#snippet child({ props, open })}
			{#if open}
				<div {...props} transition:slide={{ duration: 200 }}>
					<div
						class="max-h-[50dvh] overflow-y-auto border-b border-primary-300 bg-primary-100 px-2.5 pb-3 pt-2"
					>
						<div class="mb-3 grid grid-cols-[repeat(auto-fit,minmax(80px,1fr))] gap-1.5">
							<MassDetails
								{mixtureStore}
								ingredientId={id}
								ingredientItem={mixture}
								mass={mixture.mass}
							/>
							<Cal {mixtureStore} ingredientId={id} ingredientItem={mixture} mass={mixture.mass} />
							<div data-testid="alt-volume">
								<Helper>Volume</Helper>
								<AltUnitValue value={mixture.volume} type="volume" startAt="fl_oz" />
							</div>
							{#if hasAlcohol}
								<div data-testid="proof">
									<Helper>Strength</Helper>
									<AltUnitValue value={mixture.abv} type="abv" startAt="proof" />
								</div>
							{/if}
						</div>
						{@render substanceTable()}
					</div>
				</div>
			{/if}
		{/snippet}
	</Collapsible.Content>
</Collapsible.Root>

<style>
	table.totals-substance-map {
		td > span:last-child {
			/* style unit values */
			margin-left: 0.1rem;
		}
	}
</style>
