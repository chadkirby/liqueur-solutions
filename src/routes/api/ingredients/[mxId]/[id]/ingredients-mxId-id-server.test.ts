import { error } from '@sveltejs/kit';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readResponseBody } from '#lib/test-utils.js';
import { zIngredientItem } from '#lib/data-format.js';

import * as server from './+server.js';

let mockDB: any = {};

vi.mock('#lib/cf-bindings.js', () => ({
	getDB: () => {
		if (!mockDB) throw error(500, 'Database not available');
		return mockDB;
	},
}));

describe('/api/ingredients/[mxId]/[id] endpoint', () => {
	let locals: any;
	let params: any;
	let mockPreparedStatement: any;
	let mockBoundStatement: any;

	beforeEach(() => {
		mockBoundStatement = {
			first: vi.fn(),
			run: vi.fn(),
		};
		mockPreparedStatement = {
			bind: vi.fn().mockReturnValue(mockBoundStatement),
		};
		mockDB = {
			prepare: vi.fn().mockReturnValue(mockPreparedStatement),
		};
		locals = { userId: 'user123' };
		params = { mxId: 'mixture1', id: 'ingredient1' };
	});

	describe('GET', () => {
		it('returns 401 if unauthenticated', async () => {
			const event = { params, locals: {} } as any;
			await expect(server.GET(event)).rejects.toHaveProperty('status', 401);
		});

		it('returns 500 if the database binding is missing', async () => {
			mockDB = undefined;
			const event = { params, locals } as any;
			await expect(server.GET(event)).rejects.toHaveProperty('status', 500);
		});

		it('returns 400 if mxId missing', async () => {
			const event = { params: { id: 'ingredient1' }, locals } as any;
			await expect(server.GET(event)).rejects.toHaveProperty('status', 400);
		});

		it('returns 400 if ingredient id missing', async () => {
			const event = { params: { mxId: 'mixture1' }, locals } as any;
			await expect(server.GET(event)).rejects.toHaveProperty('status', 400);
		});

		it('returns 404 if ingredient not found', async () => {
			mockBoundStatement.first.mockResolvedValueOnce(null);
			const event = { params, locals } as any;
			await expect(server.GET(event)).rejects.toHaveProperty('status', 404);
		});

		it('returns 400 if invalid data in database', async () => {
			const invalidData = '{"invalid": "data"}';
			mockBoundStatement.first.mockResolvedValueOnce({ data: invalidData });
			const event = { params, locals } as any;
			await expect(server.GET(event)).rejects.toHaveProperty('status', 400);
		});

		it('returns 200 and ingredient data on success', async () => {
			const validIngredientData = {
				id: 'ingredient1',
				item: {
					id: 'water', // Valid substance ID
				},
			};
			const dbData = { data: JSON.stringify(validIngredientData) };
			mockBoundStatement.first.mockResolvedValueOnce(dbData);

			const event = { params, locals } as any;
			const response = await server.GET(event);
			expect(response.status).toBe(200);

			const bodyData = await readResponseBody(response.body!);
			expect(bodyData).toEqual(validIngredientData);
		});

		it('returns 500 on database error', async () => {
			mockBoundStatement.first.mockRejectedValueOnce(new Error('Database fail'));
			const event = { params, locals } as any;
			await expect(server.GET(event)).rejects.toThrow('Database fail');
		});
	});

	describe('PUT', () => {
		it('returns 401 if unauthenticated', async () => {
			const event = { params, locals: {}, request: { json: vi.fn() } } as any;
			await expect(server.PUT(event)).rejects.toHaveProperty('status', 401);
		});

		it('returns 500 if the database binding is missing', async () => {
			mockDB = undefined;
			const event = { params, locals, request: { json: vi.fn() } } as any;
			await expect(server.PUT(event)).rejects.toHaveProperty('status', 500);
		});

		it('returns 400 if mxId missing', async () => {
			const event = { params: { id: 'ingredient1' }, locals, request: { json: vi.fn() } } as any;
			await expect(server.PUT(event)).rejects.toHaveProperty('status', 400);
		});

		it('returns 400 if ingredient id missing', async () => {
			const event = { params: { mxId: 'mixture1' }, locals, request: { json: vi.fn() } } as any;
			await expect(server.PUT(event)).rejects.toHaveProperty('status', 400);
		});

		it('returns 400 if invalid data provided', async () => {
			const invalidData = { invalid: 'data' };
			const event = {
				params,
				locals,
				request: { json: vi.fn().mockResolvedValue(invalidData) },
			} as any;
			vi.spyOn(zIngredientItem, 'safeParse').mockReturnValue({
				success: false,
				error: { issues: [] },
			} as any);
			await expect(server.PUT(event)).rejects.toHaveProperty('status', 400);
		});

		it('returns 200 and ok on success', async () => {
			const validData = {
				id: 'ingredient1',
				item: {
					id: 'substance1',
				},
			};
			const event = {
				params,
				locals,
				request: { json: vi.fn().mockResolvedValue(validData) },
			} as any;
			vi.spyOn(zIngredientItem, 'safeParse').mockReturnValue({
				success: true,
				data: validData,
			} as any);
			mockBoundStatement.run.mockResolvedValueOnce({ success: true });

			const response = await server.PUT(event);
			expect(response.status).toBe(200);
			const bodyData = await readResponseBody(response.body!);
			expect(bodyData).toEqual({ ok: true });
		});

		it('returns 500 on database error', async () => {
			const validData = {
				id: 'ingredient1',
				item: {
					id: 'substance1',
				},
			};
			const event = {
				params,
				locals,
				request: { json: vi.fn().mockResolvedValue(validData) },
			} as any;
			vi.spyOn(zIngredientItem, 'safeParse').mockReturnValue({
				success: true,
				data: validData,
			} as any);
			mockBoundStatement.run.mockRejectedValueOnce(new Error('Database fail'));

			await expect(server.PUT(event)).rejects.toThrow('Database fail');
		});
	});

	describe('DELETE', () => {
		it('returns 401 if unauthenticated', async () => {
			const event = { params, locals: {} } as any;
			await expect(server.DELETE(event)).rejects.toHaveProperty('status', 401);
		});

		it('returns 500 if the database binding is missing', async () => {
			mockDB = undefined;
			const event = { params, locals } as any;
			await expect(server.DELETE(event)).rejects.toHaveProperty('status', 500);
		});

		it('returns 400 if mxId missing', async () => {
			const event = { params: { id: 'ingredient1' }, locals } as any;
			await expect(server.DELETE(event)).rejects.toHaveProperty('status', 400);
		});

		it('returns 400 if ingredient id missing', async () => {
			const event = { params: { mxId: 'mixture1' }, locals } as any;
			await expect(server.DELETE(event)).rejects.toHaveProperty('status', 400);
		});

		it('returns 200 and ok on success', async () => {
			mockBoundStatement.run.mockResolvedValueOnce({ success: true });
			const event = { params, locals } as any;
			const response = await server.DELETE(event);
			expect(response.status).toBe(200);
			const bodyData = await readResponseBody(response.body!);
			expect(bodyData).toEqual({ ok: true });
		});

		it('returns 500 on database error', async () => {
			mockBoundStatement.run.mockRejectedValueOnce(new Error('Database fail'));
			const event = { params, locals } as any;
			await expect(server.DELETE(event)).rejects.toMatchObject({
				status: 500,
				body: { message: expect.not.stringContaining('Database') },
			});
		});
	});
});
