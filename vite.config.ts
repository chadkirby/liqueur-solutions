import { execFileSync } from 'node:child_process';
import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';
import { svelteTesting } from '@testing-library/svelte/vite';

// The commit and its time, such as "84d615d 2027-01-01T16:11:00-08:00", shown in the files drawer
const version = execFileSync('git', ['log', '-1', '--format=%h %cI'], { encoding: 'utf8' }).trim();

/**
 * Vite configuration.
 *
 * @see https://vitest.dev/config
 */
export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			preprocess: vitePreprocess(),
			adapter: adapter(),
			version: { name: version },
			// The service worker opens every page with the same HTML, so its links can't depend on the path
			paths: { relative: false },
		}),
		svelteTesting(),
	],
	build: {
		// Required: tells Vite to create source maps
		sourcemap: true,
	},
	test: {
		include: ['src/**/*.{test,spec}.{js,ts}', 'src/**/*.{test,spec}.svelte.{js,ts}'],
		environment: 'jsdom',
		setupFiles: ['./vitest-setup.js'],
	},

	// Tell Vitest to use the `browser` entry points in `package.json` files, even though it's running in Node
	resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,
	// Pre-bundling SvelteKit gives the dev server a second HttpError class, so error(401) becomes a 500
	ssr: { optimizeDeps: { exclude: ['@sveltejs/kit'] } },
	server: { allowedHosts: ['ck.lion-solfege.ts.net'] },
});
