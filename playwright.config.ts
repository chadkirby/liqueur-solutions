import type { PlaywrightTestConfig } from '@playwright/test';

const config: PlaywrightTestConfig = {
	webServer: {
		// Preview mode, so tests use test accounts and don't report errors to Rollbar
		command:
			'pnpm exec cf d1 migrations apply 15b78121-0d68-46b0-b8c1-e8058593e2e0 --local && pnpm vite build --mode preview && pnpm preview',
		port: 4173,
	},
	testDir: 'tests',
	// It's a phone app first. Tests of the wide layout set their own size.
	use: { viewport: { width: 390, height: 664 } },
	testMatch: /(.+\.)?(test|spec)\.[jt]s/,
	projects: [
		{ name: 'chromium', use: { browserName: 'chromium' } },
		// Storage timing differs between browsers, so check that mixtures are kept in WebKit too.
		{ name: 'webkit', testMatch: /new-mixture-test\.ts/, use: { browserName: 'webkit' } },
	],
};

export default config;
