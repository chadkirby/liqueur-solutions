<!-- NumberSpinner.svelte -->
<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { UnreachableTargetError } from '#lib/unreachable-target.js';
	import { digitsForDisplay } from '#lib/utils.js';

	interface Props {
		value: number;
		set: (n: number) => number;
		increment: () => number;
		decrement: () => number;
		format: (n: number) => string;
		minMax?: { min: number; max: number };
		divId?: string;
		unitSuffix?: string;
		class?: string;
	}

	let {
		value,
		set,
		increment,
		decrement,
		format,
		minMax = { min: 0, max: Infinity },
		unitSuffix = '',
		divId,
		class: classProp,
	}: Props = $props();

	if (value === undefined) {
		throw new Error('Value is required');
	}

	function clamp(value: number) {
		return Math.min(minMax.max, Math.max(minMax.min, value));
	}
	// Internal state
	let touchStartY = $state(0);
	let isKeyboardEditing = $state(false);
	let touchStartTime = $state(0);
	let formattedValue = $derived(
		isKeyboardEditing ? value.toFixed(digitsForDisplay(value, minMax.max)) : format(value),
	);
	let input: HTMLInputElement | null = $state(null);

	// Why the last change couldn't be made
	let problem = $state('');
	let problemTimer: ReturnType<typeof setTimeout> | undefined;
	function showProblem(message: string) {
		clearTimeout(problemTimer);
		problem = message;
		if (message) problemTimer = setTimeout(() => (problem = ''), 6000);
	}
	onDestroy(() => clearTimeout(problemTimer));

	// Keep the message on screen when its field is near the right edge
	function keepOnScreen(node: HTMLElement) {
		const overflow = node.getBoundingClientRect().right + 8 - document.documentElement.clientWidth;
		if (overflow > 0) node.style.left = `${-overflow}px`;
	}

	// Handle keyboard input
	function handleKeyDown(e: KeyboardEvent) {
		const { key, metaKey } = e;
		if (key === 'Enter' || key === 'Tab') {
			const newValue = Number((e.target as HTMLInputElement).value);
			if (!isNaN(newValue)) {
				// Update the value but keep editing
				setValue(newValue);
			}
			handleBlur();
			return;
		}
		if (key === 'Enter' || key === 'Escape' || key === 'Tab') {
			finishEditing();
			// Don't call handleBlur() - it will be called automatically by the browser
		} else if (key === 'ArrowUp') {
			if (isKeyboardEditing) finishEditing();
			e.preventDefault();
			attempt(increment);
		} else if (key === 'ArrowDown') {
			if (isKeyboardEditing) finishEditing();
			e.preventDefault();
			attempt(decrement);
		} else if (!metaKey && /^[^\d.]$/.test(key)) {
			// ignore non-numeric keys
			e.preventDefault();
		} else if (!isKeyboardEditing) {
			// enter keyboard editing mode
			handleFocus(e);
		}
	}

	// Handle focus/blur for keyboard editing mode
	function handleFocus(e: Event) {
		e.preventDefault();
		e.stopPropagation();
		isKeyboardEditing = true;
		showProblem('');
		// Select the entire input value
		setTimeout(() => input?.select(), 1);
	}

	function handleBlur() {
		finishEditing();
		input?.blur();
	}

	function finishEditing() {
		isKeyboardEditing = false;
	}

	// Handle direct input
	function handleChange(event: Event) {
		const target = event.target as HTMLInputElement;
		if (!/\d/.test(target.value)) return;

		const newValue = Number(target.value);
		if (!isNaN(newValue)) {
			// Update the value but keep editing
			setValue(newValue);
		}
	}

	// Handle touch events
	// Define the action to handle touch events with passive: false
	function touchHandler(node: HTMLElement) {
		function start(event: TouchEvent) {
			event.preventDefault();
			touchStartY = event.touches[0].clientY;
			touchStartTime = Date.now();
		}

		function move(event: TouchEvent) {
			event.preventDefault();
			if (isKeyboardEditing) return;

			const touchY = event.touches[0].clientY;
			const diff = touchStartY - touchY;

			if (Math.abs(diff) > 10) {
				attempt(diff > 0 ? increment : decrement);
				touchStartY = touchY;
			}
		}

		function end(event: TouchEvent) {
			event.preventDefault();
			const touchDuration = Date.now() - touchStartTime;
			const touchMovement = Math.abs(event.changedTouches[0].clientY - touchStartY);

			if (touchDuration < 200 && touchMovement < 10) {
				isKeyboardEditing = true;
				input?.focus();
			}
		}

		node.addEventListener('touchstart', start, { passive: false });
		node.addEventListener('touchmove', move, { passive: false });
		node.addEventListener('touchend', end, { passive: false });
		return {
			destroy() {
				node.removeEventListener('touchstart', start);
				node.removeEventListener('touchmove', move);
				node.removeEventListener('touchend', end);
			},
		};
	}

	function setValue(newValue: number) {
		// If the value can't be changed, Svelte has nothing to update, so the
		// input would keep showing what was typed.
		tick().then(() => {
			if (input) input.value = formattedValue;
		});
		// Clamp the value between min and max
		const clampedValue = clamp(newValue);
		if (clampedValue !== value) {
			return attempt(() => set(clampedValue));
		}
		return value;
	}

	/** Make a change. If it can't be made, keep the value as it was and say why. */
	function attempt(change: () => number): number {
		try {
			value = change();
			showProblem('');
		} catch (e) {
			showProblem(e instanceof UnreachableTargetError ? e.message : 'Can’t set that value.');
		}
		return value;
	}
</script>

<div
	id={divId}
	class="relative flex items-center whitespace-nowrap font-mono leading-[18px] {classProp}"
>
	<input
		bind:this={input}
		use:touchHandler
		inputmode="decimal"
		pattern="[0-9]*[.]?[0-9]*"
		value={formattedValue}
		onchange={handleChange}
		onkeydown={handleKeyDown}
		onfocus={handleFocus}
		onblur={handleBlur}
		onclick={(e) => e.stopPropagation()}
		autocomplete="off"
		class="
				block
				w-full
				ls-rounded-box
				{isKeyboardEditing ? 'text-center' : 'text-right'}
			"
	/><span class="ml-0.5 text-xs w-5">{unitSuffix}</span>
	{#if problem}
		{#key problem}
			<span
				use:keepOnScreen
				role="alert"
				class="absolute left-0 top-full z-20 mt-1 w-max max-w-52 whitespace-normal rounded-md bg-primary-800 px-2 py-1.5 text-left font-sans text-sm font-normal text-white shadow-lg"
			>
				{problem}
			</span>
		{/key}
	{/if}
</div>
