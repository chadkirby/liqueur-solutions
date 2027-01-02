import type { D1Database } from '@cloudflare/workers-types/2023-07-01';
import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { lastLoginMethod } from 'better-auth/plugins';
import { MIN_PASSWORD_LENGTH } from '#lib/password-policy.js';
import { sendMail } from './mail.js';
import { allowResetCode, DISABLED_CODE_PATHS, passwordResetPlugin } from './password-reset.js';

const LIVE_DOMAIN = 'liqueur-solutions.com';
const SESSION_SECONDS = 30 * 24 * 60 * 60;

export interface AuthEnv {
	db: D1Database;
	secret?: string;
	googleClientId?: string;
	googleClientSecret?: string;
	resendApiKey?: string;
}

/** Google's tokens are for calling its APIs, which this app never does, so don't keep them. */
async function withoutTokens<T extends object>(account: T) {
	return {
		data: {
			...account,
			accessToken: null,
			refreshToken: null,
			idToken: null,
			accessTokenExpiresAt: null,
			refreshTokenExpiresAt: null,
		},
	};
}

/**
 * Better Auth for one request. The address it arrived on decides where passkeys work, so that each
 * preview and localhost have their own.
 */
export function createAuth(
	env: AuthEnv,
	url: URL,
	waitUntil: (promise: Promise<unknown>) => void = () => {},
) {
	const { hostname, origin } = url;
	const isLocal = hostname === 'localhost';
	const isLive = hostname === LIVE_DOMAIN || hostname.endsWith(`.${LIVE_DOMAIN}`);
	// Changing this on the live site signs everyone out
	const secret = env.secret || (isLocal ? 'only-for-local-development-on-localhost' : undefined);
	if (!secret) throw new Error('BETTER_AUTH_SECRET is not set');

	return betterAuth({
		baseURL: origin,
		trustedOrigins: [origin],
		secret,
		database: env.db,
		emailAndPassword: {
			enabled: true,
			minPasswordLength: MIN_PASSWORD_LENGTH,
			revokeSessionsOnPasswordReset: true,
		},
		socialProviders:
			env.googleClientId && env.googleClientSecret
				? { google: { clientId: env.googleClientId, clientSecret: env.googleClientSecret } }
				: {},
		onAPIError: { errorURL: '/sign-in' },
		session: { expiresIn: SESSION_SECONDS },
		user: {
			deleteUser: {
				enabled: true,
				beforeDelete: async ({ id }) => {
					await env.db.batch([
						env.db.prepare('DELETE FROM ingredients WHERE userid = ?').bind(id),
						env.db.prepare('DELETE FROM mixtures WHERE userid = ?').bind(id),
					]);
				},
			},
		},
		databaseHooks: {
			verification: {
				create: {
					before: async ({ identifier }, ctx) => allowResetCode(env.db, identifier, ctx?.path),
				},
			},
			user: {
				update: {
					// Nobody checks an address at sign-up, so someone else may have made this account. The
					// first reset proves who owns the address, and must leave no other way in.
					after: async ({ id }, ctx) => {
						if (ctx?.path !== '/email-otp/reset-password') return;
						await env.db.prepare('DELETE FROM passkey WHERE userId = ?').bind(id).run();
					},
				},
			},
			account: { create: { before: withoutTokens }, update: { before: withoutTokens } },
		},
		rateLimit: {
			enabled: !isLocal,
			storage: 'database',
			customRules: {
				'/passkey/*': { window: 60, max: 10 },
				'/get-session': false, // Every page asks for this, and counting it means writing to D1
			},
		},
		advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
		disabledPaths: DISABLED_CODE_PATHS,
		telemetry: { enabled: false },
		plugins: [
			lastLoginMethod({ maxAge: SESSION_SECONDS }),
			passwordResetPlugin({
				waitUntil,
				send: async (mail) => {
					if (env.resendApiKey) return sendMail(env.resendApiKey, mail);
					if (!isLocal) throw new Error('RESEND_API_KEY is not set');
					console.log(`Email to ${mail.to}\n${mail.subject}\n\n${mail.text}`);
				},
			}),
			passkey({
				rpID: isLive ? LIVE_DOMAIN : hostname,
				rpName: 'Liqueur Solutions',
				origin,
				authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
			}),
		],
	});
}
