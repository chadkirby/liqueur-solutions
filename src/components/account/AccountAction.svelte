<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	interface Props extends HTMLButtonAttributes {
		look?: 'main' | 'plain' | 'danger';
		children: Snippet;
	}

	let { look = 'plain', type = 'button', children, ...rest }: Props = $props();

	const looks = {
		main: 'border-primary-800 bg-primary-800 text-white',
		plain: 'border-primary-300 bg-white text-primary-800',
		danger: 'border-red-700 bg-white text-red-700',
	};
</script>

<button
	{type}
	{...rest}
	class={[
		'flex h-10 w-full items-center justify-center rounded-full border px-4 text-sm font-medium disabled:opacity-50',
		looks[look],
	]}
>
	{@render children()}
</button>
