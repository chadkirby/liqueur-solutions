import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_CLERK_PUBLISHABLE_KEY: { public: true, static: true },
	// Read when the Worker starts, because previews and the live site have different secrets. It is
	// optional so that builds run without it. If it is missing on the site, nobody can sync.
	CLERK_SECRET_KEY: { schema: (value) => value },
});
