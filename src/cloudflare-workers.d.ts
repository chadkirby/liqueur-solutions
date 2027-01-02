/** Bindings configured in cloudflare.config.ts. */
declare module 'cloudflare:workers' {
	export const env: {
		/** D1 database for mixture files */
		MIXTURES_DB?: import('@cloudflare/workers-types/2023-07-01').D1Database;
	};
	export function waitUntil(promise: Promise<unknown>): void;
}
