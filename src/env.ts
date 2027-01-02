import { defineEnvVars } from '@sveltejs/kit/env';

const optional = { schema: (value: string | undefined) => value };

export const variables = defineEnvVars({
	PUBLIC_CLERK_PUBLISHABLE_KEY: { public: true, static: true },
	// 'clerk' or 'better-auth'
	PUBLIC_SIGN_IN: { public: true, static: true },
	// Without it, there is no Google button
	PUBLIC_GOOGLE_CLIENT_ID: { public: true, static: true, ...optional },

	// Secrets are read when the Worker starts, because previews and the live site have different ones.
	// They are optional so that builds run without them. If the one for signing in is missing on the
	// site, nobody can sync.
	CLERK_SECRET_KEY: optional,
	BETTER_AUTH_SECRET: optional,
	GOOGLE_CLIENT_SECRET: optional,
	// Sends password reset codes. Locally, the code is printed in the terminal instead.
	RESEND_API_KEY: optional,
});
