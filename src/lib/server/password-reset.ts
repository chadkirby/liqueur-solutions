import type { D1Database } from '@cloudflare/workers-types/2023-07-01';
import { emailOTP } from 'better-auth/plugins';
import { nanoid } from 'nanoid';

const DAY_MS = 86_400_000;
const MAX_CODES_PER_DAY = 3;

/** How Better Auth names the row that holds a reset code: this prefix, then the email. */
const CODE_PREFIX = 'forget-password-otp-';
/** Our own rows, which count the codes an account was sent: this prefix, then the email. */
const COUNT_PREFIX = 'password-reset-count-';

/**
 * The emailed-code plugin can also sign people in and change their address. Codes are only for
 * password resets here, so everything else is off.
 */
export const DISABLED_CODE_PATHS = [
	'/sign-in/email-otp',
	'/email-otp/send-verification-otp',
	'/email-otp/check-verification-otp',
	'/email-otp/verify-email',
	'/forget-password/email-otp',
	'/email-otp/request-email-change',
	'/email-otp/change-email',
];

export function passwordResetPlugin(options: {
	send: (mail: { to: string; subject: string; text: string }) => Promise<void>;
	/** Keeps the Worker running until the promise settles, after the response has been sent */
	waitUntil: (promise: Promise<unknown>) => void;
}) {
	return emailOTP({
		otpLength: 6,
		expiresIn: 15 * 60,
		allowedAttempts: 5,
		storeOTP: 'hashed',
		rateLimit: { window: 15 * 60, max: 5 },
		sendVerificationOTP: async ({ email, otp, type }) => {
			if (type !== 'forget-password') return;
			const sending = options
				.send({
					to: email,
					subject: 'Your Liqueur Solutions password reset code',
					text: [
						`Your password reset code is ${otp}`,
						'',
						'It works for 15 minutes. If you didn’t ask for it, you can ignore this email. Your password hasn’t changed.',
					].join('\n'),
				})
				.catch((err) => console.error('Failed to send a password reset code:', err.message));
			// Don't wait, or how long the answer takes would show whether the address has an account
			options.waitUntil(sending);
		},
	});
}

/**
 * Whether a new reset code may be stored. An account gets three a day, because each one brings five
 * more guesses, and anyone can ask for them.
 */
export async function allowResetCode(
	db: D1Database,
	identifier: string,
	requestPath: string | undefined,
): Promise<boolean> {
	// A wrong guess stores the same row again. Only asking for a code counts.
	if (requestPath !== '/email-otp/request-password-reset') return true;
	if (!identifier.startsWith(CODE_PREFIX)) return true;
	const email = identifier.slice(CODE_PREFIX.length);
	const user = await db.prepare('SELECT 1 FROM "user" WHERE email = ?').bind(email).first();
	if (!user) return true; // Better Auth doesn't send a code to an address without an account

	const now = new Date();
	const counter = COUNT_PREFIX + email;
	const [, counted] = await db.batch([
		db
			.prepare('DELETE FROM verification WHERE identifier = ?1 AND expiresAt <= ?2')
			.bind(counter, now.toISOString()),
		db
			.prepare(
				`INSERT INTO verification (id, identifier, value, expiresAt, createdAt, updatedAt)
				SELECT ?1, ?2, '', ?3, ?4, ?4
				WHERE (SELECT COUNT(*) FROM verification WHERE identifier = ?2) < ?5`,
			)
			.bind(
				nanoid(),
				counter,
				new Date(now.getTime() + DAY_MS).toISOString(),
				now.toISOString(),
				MAX_CODES_PER_DAY,
			),
	]);
	return counted.meta.changes === 1;
}
