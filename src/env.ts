import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_CLERK_PUBLISHABLE_KEY: { public: true, static: true },
	// Read when the Worker starts, because previews and the live site have different secrets. Builds run
	// without it. Deploys check that it is set (bindings.secret in cloudflare.config.ts).
	CLERK_SECRET_KEY: { schema: (value) => value },
});
