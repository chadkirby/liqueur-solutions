// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newSpirit } from '#lib/mixture-factories.js';
import { Mixture } from '#lib/mixture.js';
import type { Share } from '#lib/share.js';
import { POST } from './+server.js';
import { GET } from './[id]/+server.js';

let sqlite: DatabaseSync;
// As much of D1 as these endpoints use, in memory, with the real tables
vi.mock('#lib/cf-bindings.js', () => ({
	getDB: () => ({
		prepare: (sql: string) => ({
			bind: (...values: any[]) => ({
				run: async () => sqlite.prepare(sql).run(...values),
				first: async (column: string) => sqlite.prepare(sql).get(...values)?.[column] ?? null,
			}),
		}),
	}),
}));

describe('short links', () => {
	let share: Share;

	beforeEach(() => {
		sqlite = new DatabaseSync(':memory:');
		for (const file of readdirSync('migrations').sort()) {
			sqlite.exec(readFileSync(`migrations/${file}`, 'utf8'));
		}
		const item = newSpirit(500, 40);
		const mixture = new Mixture().addIngredient({ name: 'rum', mass: item.mass, item });
		share = { name: 'Punch', rootIngredientId: mixture.id, ingredients: mixture.serialize() };
	});

	function post(body: unknown, userId: string | undefined = 'user1') {
		const text = typeof body === 'string' ? body : JSON.stringify(body);
		const request = new Request('http://localhost/api/shares', { method: 'POST', body: text });
		return POST({ request, locals: { userId } } as any);
	}
	const getId = async (response: Response) => (await response.json()).id as string;
	const open = (id: string) => GET({ params: { id }, locals: {} } as any);

	it('opens a copy of the mixture without signing in', async () => {
		const id = await getId(await post(share));
		expect(id).toMatch(/^[0-9a-z]{10}$/);
		expect(await (await open(id)).json()).toEqual(share);
	});

	it('gives the same mixture the same link, and a changed one another', async () => {
		const id = await getId(await post(share));
		expect(await getId(await post(share))).toBe(id);
		expect(await getId(await post({ ...share, name: 'Rum punch' }))).not.toBe(id);
		expect(await getId(await post(share, 'user2'))).not.toBe(id);
		expect(await (await open(id)).json()).toEqual(share);
	});

	it('only makes links for people who are signed in', async () => {
		const request = new Request('http://localhost/', { method: 'POST', body: '{}' });
		await expect(POST({ request, locals: {} } as any)).rejects.toHaveProperty('status', 401);
	});

	it('refuses anything that is not a mixture', async () => {
		const withoutRoot = { ...share, ingredients: share.ingredients.slice(1) };
		for (const body of ['', '{}', { ...share, extra: 1 }, withoutRoot]) {
			await expect(post(body)).rejects.toHaveProperty('status', 400);
		}
		const big = { ...share, name: 'x'.repeat(100_000) };
		await expect(post(big)).rejects.toHaveProperty('status', 413);
	});

	it('says when there is no such link', async () => {
		await expect(open('0123456789')).rejects.toHaveProperty('status', 404);
	});

	it('does not tell about database errors', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		sqlite.exec('DROP TABLE shares');
		const expected = { status: 500, body: { message: expect.not.stringContaining('shares') } };
		await expect(post(share)).rejects.toMatchObject(expected);
		await expect(open('0123456789')).rejects.toMatchObject(expected);
	});
});
