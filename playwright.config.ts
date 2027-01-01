import type { PlaywrightTestConfig } from '@playwright/test';

const config: PlaywrightTestConfig = {
	webServer: {
		command: 'pnpm build && pnpm preview',
		port: 4173,
	},
	testDir: 'tests',
	testMatch: /(.+\.)?(test|spec)\.[jt]s/,
	projects: [
		{ name: 'chromium', use: { browserName: 'chromium' } },
		// Storage timing differs between browsers, so check that mixtures are kept in WebKit too.
		{ name: 'webkit', testMatch: /new-mixture-test\.ts/, use: { browserName: 'webkit' } },
	],
};

export default config;
