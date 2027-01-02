import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { writable } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CLERK_CONTEXT_KEY } from '#lib/contexts.js';
import { newSpirit } from '#lib/mixture-factories.js';
import { Mixture } from '#lib/mixture.js';
import { persistenceContext } from '#lib/persistence.js';
import { generateStorageId } from '#lib/storage-id.js';
import EditPage from './+page.svelte';

const { page } = vi.hoisted(() => ({
	page: { params: { id: '' }, data: {}, url: new URL('http://localhost/') },
}));
vi.mock('$app/state', () => ({ page }));
// The list of files shows the version of the app, which tests don't have
vi.mock('../../../components/nav/FilesDrawer.svelte', () => ({ default: () => {} }));
// Keep everything in memory, because there is no IndexedDB here
vi.mock('#lib/storage.js', () => ({ openStorage: () => undefined, deleteStorage: vi.fn() }));

const volumeOf = (header: HTMLElement) => header.querySelector<HTMLInputElement>('input')!;
const spirit = () => screen.getByTestId('mixture-ingredient-accordion-header');
const undo = () => screen.getAllByRole('button', { name: /undo/i })[0];

describe('the mixture on screen', () => {
	let id: string;

	beforeEach(async () => {
		id = generateStorageId();
		page.params.id = id;
		const mixture = new Mixture();
		const item = newSpirit(500, 40);
		mixture.addIngredient({ name: 'rum', mass: item.mass, item });
		await persistenceContext.createMx({ id, name: 'Punch', mixture, starred: false });
		render(EditPage, {
			context: new Map([[CLERK_CONTEXT_KEY, { instance: writable(null), user: writable(null) }]]),
		});
		await waitFor(() => expect(volumeOf(spirit())).toHaveValue('500'));
	});

	function storedIngredients() {
		return persistenceContext.getIngredientsCollection(id)!;
	}

	/** Change the mass of the rum the way a sync does, straight in the collection */
	async function syncMass(factor: number) {
		const root = persistenceContext.mixtureFiles!.findOne({ id })!.rootIngredientId;
		const stored = storedIngredients().findOne({ id: root }, { reactive: false })!;
		const ingredients = (stored.item as any).ingredients.map((rum: any) => ({
			...rum,
			mass: rum.mass * factor,
		}));
		await storedIngredients().replaceOne({ id: root }, { id: root, item: { ingredients } });
	}

	async function typeVolume(volume: string) {
		const user = userEvent.setup();
		await user.clear(volumeOf(spirit()));
		await user.type(volumeOf(spirit()), `${volume}{Enter}`);
	}

	it('keeps its undo history after its own save', async () => {
		await typeVolume('700');
		// Undo is ready a second after the last edit
		await waitFor(() => expect(undo()).toBeEnabled(), { timeout: 3000 });
		expect(volumeOf(spirit())).toHaveValue('700');
		await userEvent.click(undo());
		await waitFor(() => expect(volumeOf(spirit())).toHaveValue('500'));
	});

	it('shows an amount that was changed on another device', async () => {
		await new Promise((resolve) => setTimeout(resolve, 50)); // Opening it saves it
		await syncMass(2);
		await waitFor(() => expect(volumeOf(spirit())).toHaveValue('1000'));
	});

	it('shows an amount that was changed elsewhere while saving', async () => {
		const upsertMx = persistenceContext.upsertMx;
		vi.spyOn(persistenceContext, 'upsertMx').mockImplementationOnce(async (...args) => {
			const saved = await upsertMx(...args);
			await syncMass(2);
			await new Promise((resolve) => setTimeout(resolve, 20));
			return saved;
		});
		await typeVolume('700');
		await waitFor(() => expect(volumeOf(spirit())).toHaveValue('1400'));
	});

	it('keeps an edit that could not be saved', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.spyOn(persistenceContext, 'upsertMx').mockRejectedValueOnce(new Error('disk full'));
		await typeVolume('700');
		await waitFor(() =>
			expect(log).toHaveBeenCalledWith('Error saving mixture:', expect.any(Error)),
		);
		expect(volumeOf(spirit())).toHaveValue('700');
	});
});
