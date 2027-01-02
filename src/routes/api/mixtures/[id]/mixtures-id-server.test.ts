import { error } from '@sveltejs/kit';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { zFileDataV2, type FileDataV2 } from '#lib/data-format.js';

import * as server from './+server.js';
import { readResponseBody } from '#lib/test-utils.js';

let mockDB: any = {};

vi.mock('#lib/cf-bindings.js', () => ({
	getDB: () => {
		if (!mockDB) throw error(500, 'Database not available');
		return mockDB;
	},
}));

describe('/api/mixtures/[id] endpoint', () => {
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
			batch: vi.fn(),
		};
		locals = { userId: 'user123' };
		params = { id: 'mix1' };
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

		it('returns 404 if file not found', async () => {
			mockBoundStatement.first.mockResolvedValueOnce(null);
			const event = { params, locals } as any;
			await expect(server.GET(event)).rejects.toHaveProperty('status', 404);
		});

		it('returns 400 if invalid data', async () => {
			const invalidData = {
				userid: 'user123',
				id: 'mix1',
				// Missing required fields
				starred: false,
			};
			mockBoundStatement.first.mockResolvedValueOnce(invalidData);
			const event = { params, locals } as any;
			await expect(server.GET(event)).rejects.toHaveProperty('status', 400);
		});

		it('returns 200 and file data on success', async () => {
			const dbData = {
				userid: 'user123',
				id: 'mix1',
				name: 'Test Mixture',
				desc: 'desc',
				rootIngredientId: 'root',
				updated: new Date().toISOString(),
				hash: 'hash',
				starred: false,
			};
			mockBoundStatement.first.mockResolvedValueOnce(dbData);
			const event = { params, locals } as any;
			const response = await server.GET(event);
			expect(response.status).toBe(200);
			const bodyData = await readResponseBody(response.body!);

			// Should return data without userid field
			const { userid, ...expectedData } = dbData;
			expect(bodyData).toEqual(expectedData);
		});

		it('returns 500 on database error', async () => {
			mockBoundStatement.first.mockRejectedValueOnce(new Error('Database fail'));
			const event = { params, locals } as any;
			await expect(server.GET(event)).rejects.toThrowError('Database fail');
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

		it('returns 400 if invalid data', async () => {
			const event = {
				params,
				locals,
				request: { json: vi.fn().mockResolvedValue({ not: 'valid' }) },
			} as any;
			vi.spyOn(zFileDataV2, 'safeParse').mockReturnValue({
				success: false,
				error: { issues: [] },
			} as any);
			await expect(server.PUT(event)).rejects.toHaveProperty('status', 400);
		});

		it('returns 400 if the data is for another mixture', async () => {
			const data = {
				id: 'mix2',
				name: 'Test Mixture',
				desc: 'desc',
				rootIngredientId: 'root',
				updated: new Date().toISOString(),
				hash: 'hash',
				starred: false,
			};
			vi.spyOn(zFileDataV2, 'safeParse').mockReturnValue({ success: true, data } as any);
			const event = { params, locals, request: { json: async () => data } } as any;
			await expect(server.PUT(event)).rejects.toHaveProperty('status', 400);
			expect(mockDB.prepare).not.toHaveBeenCalled();
		});

		it('returns 200 and ok on success', async () => {
			const validData: FileDataV2 = {
				id: 'mix1',
				name: 'Test Mixture',
				desc: 'desc',
				rootIngredientId: 'root',
				updated: new Date().toISOString(),
				hash: 'hash',
				starred: false,
			};
			const event = {
				params,
				locals,
				request: { json: vi.fn().mockResolvedValue(validData) },
			} as any;
			vi.spyOn(zFileDataV2, 'safeParse').mockReturnValue({ success: true, data: validData } as any);
			mockBoundStatement.run.mockResolvedValueOnce({ success: true });
			const response = await server.PUT(event);
			expect(response.status).toBe(200);
			const bodyData = await readResponseBody(response.body!);
			expect(bodyData).toEqual({ ok: true });
		});

		it('returns 500 on write error', async () => {
			const validData: FileDataV2 = {
				id: 'mix1',
				name: 'Test Mixture',
				desc: 'desc',
				rootIngredientId: 'root',
				updated: new Date().toISOString(),
				hash: 'hash',
				starred: false,
			};
			const event = {
				params,
				locals,
				request: { json: vi.fn().mockResolvedValue(validData) },
			} as any;
			vi.spyOn(zFileDataV2, 'safeParse').mockReturnValue({ success: true, data: validData } as any);
			mockBoundStatement.run.mockRejectedValueOnce(new Error('Database fail'));
			await expect(server.PUT(event)).rejects.toMatchObject({
				status: 500,
				body: { message: expect.not.stringContaining('Database') },
			});
		});

		it('returns 500 on database error', async () => {
			const validData = { id: 'mix1', foo: 'bar' };
			const event = {
				params,
				locals,
				request: { json: vi.fn().mockResolvedValue(validData) },
			} as any;
			vi.spyOn(zFileDataV2, 'safeParse').mockReturnValue({ success: true, data: validData } as any);
			mockBoundStatement.run.mockRejectedValueOnce(new Error('fail'));
			await expect(server.PUT(event)).rejects.toHaveProperty('status', 500);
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

		it('deletes the mixture and its ingredients', async () => {
			mockDB.batch.mockResolvedValueOnce([{ success: true }, { success: true }]);
			const event = { params, locals } as any;
			const response = await server.DELETE(event);
			expect(response.status).toBe(200);
			const bodyData = await readResponseBody(response.body!);
			expect(bodyData).toEqual({ ok: true });
			expect(mockDB.batch).toHaveBeenCalledWith([mockBoundStatement, mockBoundStatement]);
			expect(mockDB.prepare.mock.calls).toEqual([
				['DELETE FROM mixtures WHERE userid = ? AND id = ?'],
				['DELETE FROM ingredients WHERE userid = ? AND mx_id = ?'],
			]);
			expect(mockPreparedStatement.bind.mock.calls).toEqual([
				['user123', 'mix1'],
				['user123', 'mix1'],
			]);
		});

		it('returns 500 on database error', async () => {
			mockDB.batch.mockRejectedValueOnce(new Error('Database fail'));
			const event = { params, locals } as any;
			await expect(server.DELETE(event)).rejects.toMatchObject({
				status: 500,
				body: { message: expect.not.stringContaining('Database') },
			});
		});
	});
});
