<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { fade, fly } from 'svelte/transition';
	import QRCode from '@castlenine/svelte-qrcode';
	import { MixtureStore } from '#lib/mixture-store.svelte.js';
	import { shareModal } from '#lib/share-modal-store.svelte.ts';
	import { createShareLink, type ShareLink } from '#lib/share.js';

	import CloseIcon from '../ui-primitives/CloseIcon.svelte';

	interface Props {
		mixtureStore: MixtureStore;
	}

	let { mixtureStore }: Props = $props();

	let dialogElement: HTMLElement | null = $state(null);
	// Focus the dialog itself, or its first button would look highlighted when it opens
	function focusDialog(event: Event) {
		event.preventDefault();
		dialogElement?.focus();
	}

	let link = $state.raw<ShareLink | null>(null);
	$effect(() => {
		link = null;
		if (!shareModal.isOpen) return;
		let isCurrent = true;
		createShareLink(mixtureStore.name, mixtureStore.mixture).then((newLink) => {
			if (isCurrent) link = newLink;
		});
		return () => (isCurrent = false);
	});

	let downloadUrl = $state('');
	let toastStatus = $state(false);

	const btnClass =
		'inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white p-1 text-center text-sm font-medium text-gray-900 hover:bg-gray-100 focus:outline-hidden focus:ring-4 focus:ring-gray-200 disabled:opacity-50';

	const copyUrlToClipboard = async () => {
		if (!link) return;
		try {
			await navigator.clipboard.writeText(link.url);
			toastStatus = true;
			setTimeout(() => {
				toastStatus = false;
			}, 2000);
		} catch (error) {
			console.error('Failed to copy URL to clipboard', error);
		}
	};

	const handleDownloadUrlGenerated = (url = '') => {
		downloadUrl = url;
	};

	const copyImage = async () => {
		const svg = document.querySelector('#qr-code svg');
		if (!svg) return;

		// Create a canvas with the same dimensions as the SVG
		const canvas = document.createElement('canvas');
		const ctx = canvas.getContext('2d');
		const svgData = new XMLSerializer().serializeToString(svg);

		// Create an image and wait for it to load
		const svgImage = await new Promise<HTMLImageElement>((resolve, reject) => {
			const img = new Image();
			const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
			const url = URL.createObjectURL(blob);

			img.onload = () => {
				URL.revokeObjectURL(url);
				resolve(img);
			};
			img.onerror = () => {
				URL.revokeObjectURL(url);
				reject('Failed to load image');
			};
			img.src = url;
		});

		// Draw the image to canvas
		canvas.width = svgImage.width;
		canvas.height = svgImage.height;
		ctx?.drawImage(svgImage, 0, 0);

		// Convert to blob and copy to clipboard
		const blob = await new Promise<Blob | null>((resolve) => {
			canvas.toBlob(resolve, 'image/png');
		});

		if (blob) {
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
		}
		toastStatus = true;
		setTimeout(() => {
			toastStatus = false;
		}, 2000);
	};
</script>

{#snippet content()}
	<div id="qr-code" class="flex flex-col content-center items-center gap-2">
		<div class="flex h-64 w-64 items-center justify-center">
			{#if link}
				<QRCode
					data={link.url}
					size={256}
					downloadUrlFileFormat="png"
					dispatchDownloadUrl
					on:downloadUrlGenerated={(event) => handleDownloadUrlGenerated(event.detail.url)}
				/>
			{:else}
				<p class="text-gray-500">Making a link...</p>
			{/if}
		</div>
		<p class="min-h-6 text-center text-sm text-gray-600">
			{#if link?.problem === 'signed-out'}
				This is a long link.
				<a
					href={`/sign-in?next=${encodeURIComponent(`/${mixtureStore.storeId}/edit`)}`}
					class="text-blue-600 hover:underline"
				>
					Sign in
				</a>
				to get short ones.
			{:else if link?.problem}
				A short link couldn’t be made, so this is a long one.
			{:else if link}
				<span class="select-all font-mono text-gray-900">
					{link.url.replace(/^https?:\/\//, '')}
				</span>
			{/if}
		</p>
		{#if toastStatus}
			<div
				role="status"
				transition:fly
				class="absolute z-10 top-5 left-5 w-full max-w-xs rounded-lg bg-white p-4 text-sm text-gray-500 shadow-sm"
			>
				Copied to clipboard
			</div>
		{/if}

		<div class="flex flex-row justify-center gap-2">
			<button type="button" class={btnClass} disabled={!link} onclick={copyUrlToClipboard}>
				Copy URL
			</button>
			<button type="button" class={btnClass} disabled={!link} onclick={copyImage}>
				Copy QR Code
			</button>
			{#if link && downloadUrl}
				<a
					class={btnClass}
					href={downloadUrl}
					download={(mixtureStore.name || 'my-mixture') + '.png'}
				>
					Download QR Code
				</a>
			{/if}
		</div>
	</div>
{/snippet}

<Dialog.Root bind:open={() => shareModal.isOpen, (open) => !open && shareModal.close()}>
	<Dialog.Portal>
		<Dialog.Overlay forceMount>
			{#snippet child({ props, open })}
				{#if open}
					<div
						{...props}
						class="fixed inset-0 z-50 bg-gray-900/50"
						transition:fade={{ duration: 100 }}
					></div>
				{/if}
			{/snippet}
		</Dialog.Overlay>
		<Dialog.Content forceMount bind:ref={dialogElement} onOpenAutoFocus={focusDialog}>
			{#snippet child({ props, open })}
				{#if open}
					<div
						{...props}
						data-testid="share-modal"
						transition:fade={{ duration: 100 }}
						class="fixed inset-x-4 inset-y-0 z-50 m-auto h-fit max-h-full max-w-lg overflow-y-auto rounded-sm bg-white p-4 text-gray-800 outline-hidden md:p-5"
					>
						<Dialog.Title class="sr-only">Share this mixture</Dialog.Title>
						{@render content()}
						<Dialog.Close
							aria-label="Close"
							class="absolute top-3 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-200"
						>
							<CloseIcon />
						</Dialog.Close>
					</div>
				{/if}
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
