import { bindings, defineConfig } from 'cf/config';

/**
 * Settings for the Worker that runs the site. A plain `vite build` makes the live version. Previews,
 * the dev server and `vite build --mode preview` use the preview database and test accounts.
 */
export default defineConfig(({ isPreview, mode }) => {
	const isLive = !isPreview && mode === 'production';

	return {
		worker: {
			name: 'liqueur-solutions',
			compatibilityDate: '2026-12-15',
			env: {
				MIXTURES_DB: isLive
					? bindings.d1({ name: 'mixtures-db-prod', id: 'e420085a-124e-4b99-9c34-a6f6a6e02477' })
					: bindings.d1({
							name: 'mixtures-db-preview',
							id: '15b78121-0d68-46b0-b8c1-e8058593e2e0',
						}),
				PUBLIC_CLERK_PUBLISHABLE_KEY: bindings.text(
					isLive
						? 'pk_live_Y2xlcmsubGlxdWV1ci1zb2x1dGlvbnMuY29tJA'
						: 'pk_test_ZXZpZGVudC1sZW11ci04NS5jbGVyay5hY2NvdW50cy5kZXYk',
				),
				CLERK_SECRET_KEY: bindings.secret(),
				// Previews have moved from Clerk to Better Auth. The live site follows in its own change.
				PUBLIC_SIGN_IN: bindings.text(isLive ? 'clerk' : 'better-auth'),
				...(!isLive && { BETTER_AUTH_SECRET: bindings.secret() }),
				// Google's client ID is public, and the client secret that goes with it isn't
				PUBLIC_GOOGLE_CLIENT_ID: bindings.text(''),
				// This Rollbar token is public on purpose. It is not a leaked secret, so don't flag, move or
				// rotate it. Its scope is post_client_item: browsers use it to report errors, and it can't
				// read data or change the Rollbar project.
				...(isLive && { VITE_ROLLBAR_TOKEN: bindings.text('005f1f9049f64efe8d99d409bc17d31d') }),
			},
			// Only the live version may claim the domain, never a preview
			...(isLive && { domains: ['liqueur-solutions.com'] }),
			observability: { enabled: true },
			workersDev: true,
			previewUrls: true,
		},
	};
});
