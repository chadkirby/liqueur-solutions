<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		children: Snippet;
	}

	let { title, children }: Props = $props();
</script>

<svelte:head>
	<title>{title} – Liqueur Solutions</title>
</svelte:head>

<div class="flex min-h-dvh flex-col items-center bg-primary-50 px-4 py-8 font-sans">
	<a href="/" class="mb-4 flex items-center gap-2 font-semibold text-primary-800">
		<img src="/favicon.png" alt="" class="h-8 w-8 rounded-full" />
		Liqueur Solutions
	</a>
	<main class="w-full max-w-sm rounded-lg border border-primary-200 bg-white p-6">
		<h1 class="mb-4 text-xl font-bold text-primary-900">{title}</h1>
		<div class="flex flex-col gap-4 text-primary-800">
			{@render children()}
		</div>
	</main>
</div>
