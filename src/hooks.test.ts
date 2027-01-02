import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleError as handleClientError } from './hooks.client.js';
import { handleError as handleServerError } from './hooks.server.js';

const { reportError } = vi.hoisted(() => ({ reportError: vi.fn() }));
vi.mock('#lib/rollbar.ts', () => ({ rollbar: { error: reportError } }));
vi.mock('$app/env/public', () => ({
	PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test',
	PUBLIC_SIGN_IN: 'better-auth',
}));
vi.mock('$app/env/private', () => ({ CLERK_SECRET_KEY: 'sk_test' }));
vi.mock('#lib/server/auth-for.js', () => ({ authFor: vi.fn() }));
vi.mock('@clerk/backend', () => ({ createClerkClient: () => ({}) }));

const event = {
	url: new URL('http://localhost/api/mixtures'),
	request: new Request('http://localhost/api/mixtures'),
} as any;
const notFound = { kind: 'framework', error: { status: 404, message: 'Not Found' } } as const;
const noDatabase = {
	kind: 'app',
	error: { status: 500, message: 'Database not available' },
} as const;
const unexpected = { kind: 'unknown', error: new Error('secret detail') } as const;

describe('server handleError', () => {
	let logError: ReturnType<typeof vi.spyOn>;
	beforeEach(() => {
		logError = vi.spyOn(console, 'error').mockImplementation(() => {});
	});
	afterEach(() => vi.restoreAllMocks());

	it('does not log a 404', () => {
		expect(handleServerError({ ...notFound, event })).toBeUndefined();
		expect(logError).not.toHaveBeenCalled();
	});

	it('logs a 500 and keeps its message', () => {
		expect(handleServerError({ ...noDatabase, event })).toBeUndefined();
		expect(logError).toHaveBeenCalledWith(
			'Server error:',
			expect.objectContaining({ status: 500, message: 'Database not available', method: 'GET' }),
		);
	});

	it('logs an unexpected error without sending its details to the browser', () => {
		const result = handleServerError({ ...unexpected, event });
		expect(JSON.stringify(result)).not.toContain('secret detail');
		expect(logError).toHaveBeenCalledWith(
			'Server error:',
			expect.objectContaining({ message: 'secret detail', stack: unexpected.error.stack }),
		);
	});
});

describe('client handleError', () => {
	beforeEach(() => reportError.mockClear());

	it('does not report a 404', () => {
		expect(handleClientError({ ...notFound, event })).toBeUndefined();
		expect(reportError).not.toHaveBeenCalled();
	});

	it.each([noDatabase, unexpected])('reports a 500 and an unexpected error ($kind)', (caught) => {
		handleClientError({ ...caught, event });
		expect(reportError).toHaveBeenCalledWith(
			'Client error',
			expect.objectContaining({ error: caught.error }),
		);
	});
});
