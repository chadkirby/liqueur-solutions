<!-- How much of each substance is in a mixture -->
<script lang="ts">
	import type { Mixture } from '#lib/mixture.js';

	interface Props {
		mixture: Mixture;
		/** Put each name on a line of its own, for a narrow column */
		stacked?: boolean;
	}

	let { mixture, stacked = false }: Props = $props();

	let rows = $derived(
		Array.from(mixture.makeSubstanceMap(true), ([substanceId, { mass, item }]) => {
			const volume = item.getVolume(mass);
			return {
				substanceId,
				amounts: [
					{ value: mass.toFixed(1), unit: 'g' },
					share(mass / mixture.mass),
					{ value: volume.toFixed(1), unit: 'ml' },
					share(volume / mixture.volume),
				],
			};
		}),
	);

	function share(fraction: number) {
		const percent = fraction * 100;
		return percent >= 0.1
			? { value: percent.toFixed(1), unit: '%' }
			: { value: (percent * 10000).toFixed(0), unit: 'ppm' };
	}
</script>

<table class="w-full text-primary-600">
	<thead>
		<tr class={['text-right text-xs font-semibold', !stacked && 'sm:text-sm']}>
			{#if !stacked}<th class="pl-2 text-left">Substance</th>{/if}
			<th>Mass</th>
			<th>Mass%</th>
			<th>Vol</th>
			<th class={[!stacked && 'pr-2']}>Vol%</th>
		</tr>
	</thead>
	{#each rows as { substanceId, amounts } (substanceId)}
		<tbody class="border-t border-primary-300">
			{#if stacked}
				<tr>
					<th colspan="4" scope="rowgroup" class="pt-1.5 text-left text-sm font-normal">
						{substanceId}
					</th>
				</tr>
			{/if}
			<tr>
				{#if !stacked}<td class="pl-2 text-sm">{substanceId}</td>{/if}
				{#each amounts as { value, unit }, i (i)}
					<td
						class={[
							'text-right font-mono text-[11px]',
							stacked ? 'pb-1.5' : 'pl-1.5 pt-2 last:pr-2 sm:text-sm',
						]}
					>
						{value}<span class="ml-[0.1rem]">{unit}</span>
					</td>
				{/each}
			</tr>
		</tbody>
	{/each}
</table>
