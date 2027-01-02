import { MIN_PASSWORD_LENGTH } from './password-policy.js';

const messages: Record<string, string> = {
	INVALID_EMAIL_OR_PASSWORD: 'That email and password don’t match an account.',
	INVALID_EMAIL: 'Enter a valid email address.',
	USER_ALREADY_EXISTS: 'You already have an account with this email. Sign in instead.',
	USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
		'You already have an account with this email. Sign in instead.',
	PASSWORD_TOO_SHORT: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
	PASSWORD_TOO_LONG: 'That password is too long.',
	INVALID_PASSWORD: 'That isn’t your current password.',
	INVALID_OTP: 'That code isn’t right.',
	OTP_EXPIRED: 'That code has expired. Ask for a new one.',
	TOO_MANY_ATTEMPTS: 'That code was tried too many times. Ask for a new one.',
	PASSKEY_NOT_FOUND: 'That passkey isn’t on any account here.',
	ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED: 'This device already has a passkey for your account.',
	SESSION_NOT_FRESH: 'To be safe, sign out and in again first.',
	SESSION_EXPIRED: 'To be safe, sign out and in again first.',
};

/** The browser's passkey prompt was closed, by the person or because it gave up. Nothing is wrong. */
export function isCancelled(failure: unknown) {
	const code = (failure as { code?: unknown } | null)?.code;
	return code === 'AUTH_CANCELLED' || code === 'ERROR_CEREMONY_ABORTED';
}

/** What to tell someone when Better Auth's client answers with an error, or throws one */
export function authErrorMessage(failure: unknown): string {
	const { code, status } = (failure ?? {}) as { code?: string; status?: number };
	if (status === 429) return 'Too many tries. Wait a while, then try again.';
	if (code && code in messages) return messages[code];
	if (!status && !code) return 'Couldn’t connect. Check your connection and try again.';
	return 'Something went wrong. Try again.';
}

/** What to say when Google sends someone back with an error in the address */
export function googleErrorMessage(error: string): string {
	if (error === 'access_denied') return 'Google sign-in was cancelled.';
	if (error === 'account_not_linked') {
		return 'You already have an account with this email. Sign in with your password.';
	}
	return 'Google sign-in didn’t work. Try again.';
}
