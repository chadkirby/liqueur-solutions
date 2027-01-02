/**
 * Prints the SQL for Better Auth's tables. Run it after adding a plugin or updating Better Auth, and
 * put what changed in a new file in migrations/:
 *
 *   node scripts/auth-schema.ts
 */
import { DatabaseSync } from 'node:sqlite';
import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';

const { options } = betterAuth({
	database: new DatabaseSync(':memory:'),
	rateLimit: { enabled: true, storage: 'database' },
	plugins: [passkey()],
});
const { compileMigrations } = await getMigrations(options);
console.log(await compileMigrations());
