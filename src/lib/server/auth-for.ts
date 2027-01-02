import { waitUntil } from 'cloudflare:workers';
import { BETTER_AUTH_SECRET, GOOGLE_CLIENT_SECRET, RESEND_API_KEY } from '$app/env/private';
import { PUBLIC_GOOGLE_CLIENT_ID } from '$app/env/public';
import { getDB } from '#lib/cf-bindings.js';
import { createAuth } from './auth.js';

/** Better Auth with this Worker's database and secrets, for a request to the given address */
export function authFor(url: URL) {
	return createAuth(
		{
			db: getDB(),
			secret: BETTER_AUTH_SECRET,
			googleClientId: PUBLIC_GOOGLE_CLIENT_ID,
			googleClientSecret: GOOGLE_CLIENT_SECRET,
			resendApiKey: RESEND_API_KEY,
		},
		url,
		waitUntil,
	);
}
