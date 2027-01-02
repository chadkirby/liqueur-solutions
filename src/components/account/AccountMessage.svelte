<script lang="ts">
	interface Props {
		error?: string;
		notice?: string;
	}

	let { error, notice }: Props = $props();
</script>

{#if error}
	<p role="alert" class="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
{:else if notice}
	<p role="status" class="rounded-md bg-primary-100 px-3 py-2 text-sm">{notice}</p>
{/if}
