// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { D1Database } from '@cloudflare/workers-types/2023-07-01';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuth, type AuthEnv } from './auth.js';

/** As much of D1 as the app uses, in memory, with the real tables */
function createDatabase() {
	const sqlite = new DatabaseSync(':memory:');
	for (const file of readdirSync('migrations').sort()) {
		sqlite.exec(readFileSync(`migrations/${file}`, 'utf8'));
	}
	const prepare = (sql: string, params: any[] = []) => {
		const all = async () => {
			const statement = sqlite.prepare(sql);
			const results = statement.all(...params);
			const { changes } = sqlite.prepare('SELECT changes() AS changes').get() as any;
			return { success: true, results, meta: { changes } };
		};
		return {
			bind: (...values: any[]) => prepare(sql, values),
			all,
			run: all,
			first: async () => (await all()).results[0] ?? null,
		};
	};
	const batch = async (statements: { all: () => Promise<unknown> }[]) => {
		const results = [];
		for (const statement of statements) results.push(await statement.all());
		return results;
	};
	const db = { prepare, batch, exec: async (sql: string) => sqlite.exec(sql) };
	return { sqlite, db: db as unknown as D1Database };
}

const SITE = 'http://localhost';
const email = 'someone@example.com';
const password = 'correct horse';

describe('sign-in', () => {
	let sqlite: DatabaseSync;
	let env: AuthEnv;
	let emails: string[];

	beforeEach(() => {
		const database = createDatabase();
		sqlite = database.sqlite;
		env = { db: database.db };
		emails = [];
		vi.spyOn(console, 'log').mockImplementation((text) => void emails.push(text));
	});
	afterEach(() => vi.restoreAllMocks());

	async function post(path: string, body: object, cookie = '') {
		const url = new URL(`${SITE}/api/auth${path}`);
		const response = await createAuth(env, url).handler(
			new Request(url, {
				method: 'POST',
				headers: { 'content-type': 'application/json', origin: SITE, cookie },
				body: JSON.stringify(body),
			}),
		);
		const cookies = response.headers.getSetCookie().map((value) => value.split(';')[0]);
		const answer = response.headers.get('content-type')?.includes('json')
			? await response.json()
			: undefined;
		return { status: response.status, body: answer, cookie: cookies.join('; ') };
	}
	const signUp = () => post('/sign-up/email', { email, password, name: '' });
	const requestCode = () => post('/email-otp/request-password-reset', { email });
	const lastCode = () => emails.at(-1)!.match(/code is (\d{6})/)![1];

	function addClerkAccount() {
		sqlite.exec(`INSERT INTO "user" VALUES ('user_clerk', '', '${email}', 1, NULL,
			'2025-07-01T12:00:00.000Z', '2025-07-01T12:00:00.000Z')`);
	}

	it('remembers how someone signed in', async () => {
		const { status, cookie } = await signUp();
		expect(status).toBe(200);
		expect(cookie).toContain('better-auth.last_used_login_method=email');
	});

	it('lets someone copied from Clerk set a password, and keeps their ID', async () => {
		addClerkAccount();
		expect((await post('/sign-in/email', { email, password })).status).toBe(401);
		await requestCode();
		const reset = { email, otp: lastCode(), password };
		expect((await post('/email-otp/reset-password', reset)).status).toBe(200);
		const signedIn = await post('/sign-in/email', { email, password });
		expect(signedIn.body).toMatchObject({ user: { id: 'user_clerk' } });
	});

	it('does not give a copied account to someone who signs up with its address', async () => {
		addClerkAccount();
		expect((await signUp()).status).toBe(422);
	});

	it('ends sessions and removes passkeys when a reset first proves who owns the address', async () => {
		const { body, cookie } = await signUp();
		sqlite.exec(`INSERT INTO passkey (id, publicKey, userId, credentialID, counter, deviceType,
			backedUp) VALUES ('1', 'key', '${body.user.id}', 'credential', 0, 'singleDevice', 0)`);
		await requestCode();
		await post('/email-otp/reset-password', { email, otp: lastCode(), password: 'new password' });
		expect(sqlite.prepare('SELECT * FROM passkey').all()).toEqual([]);
		const url = new URL(SITE);
		const session = await createAuth(env, url).api.getSession({ headers: new Headers({ cookie }) });
		expect(session).toBeNull();
	});

	it('emails an account at most three reset codes a day', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await signUp();
		for (let i = 0; i < 5; i++) await requestCode();
		expect(emails).toHaveLength(3);
	});

	it('does not email an address without an account, or say so', async () => {
		expect((await requestCode()).status).toBe(200);
		expect(emails).toEqual([]);
	});

	it('does not sign anyone in with an emailed code', async () => {
		await signUp();
		expect((await post('/sign-in/email-otp', { email, otp: '123456' })).status).toBe(404);
		const body = { email, type: 'sign-in' };
		expect((await post('/email-otp/send-verification-otp', body)).status).toBe(404);
	});

	it('deletes only the mixtures of the account that is deleted', async () => {
		const { body, cookie } = await signUp();
		for (const userId of [body.user.id, 'someone else']) {
			sqlite.exec(`INSERT INTO mixtures VALUES ('${userId}', 'mx', '', '', '', '', '', 1)`);
			sqlite.exec(`INSERT INTO ingredients VALUES ('${userId}', 'id', 'mx', '{}')`);
		}
		expect((await post('/delete-user', { password }, cookie)).status).toBe(200);
		for (const table of ['mixtures', 'ingredients']) {
			const rows = sqlite.prepare(`SELECT userid FROM ${table}`).all();
			expect(rows).toEqual([{ userid: 'someone else' }]);
		}
		expect(sqlite.prepare('SELECT * FROM "user"').all()).toEqual([]);
	});

	it('needs its secret everywhere but localhost', () => {
		expect(() => createAuth(env, new URL('https://liqueur-solutions.com'))).toThrow(
			'BETTER_AUTH_SECRET is not set',
		);
	});
});
