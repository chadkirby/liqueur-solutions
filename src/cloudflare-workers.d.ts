/** Bindings configured in wrangler.jsonc. */
declare module 'cloudflare:workers' {
	export const env: {
		/** D1 database for mixture files */
		MIXTURES_DB?: import('@cloudflare/workers-types/2023-07-01').D1Database;
	};
}
