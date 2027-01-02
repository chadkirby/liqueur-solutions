/**
 * Copies accounts from Clerk to Better Auth's "user" table, with the same IDs, which is what the
 * saved mixtures are stored under. Passwords stay behind, so people set a new one with a code sent
 * to their email. Nothing changes in Clerk, and running it again only adds accounts that are missing.
 *
 * It prints how many there are. Add --apply to copy them:
 *
 *   infisical run --env=dev -- node scripts/copy-clerk-accounts.ts <database ID> --apply
 *
 * The database IDs are in cloudflare.config.ts. Add --local to use the local database instead.
 */
import { execFileSync } from 'node:child_process';

interface ClerkUser {
	id: string;
	first_name: string | null;
	last_name: string | null;
	primary_email_address_id: string | null;
	email_addresses: {
		id: string;
		email_address: string;
		verification: { status: string } | null;
	}[];
	created_at: number;
}

const PAGE_SIZE = 100;
const INSERT = `INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
	VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`;

export function toStatement(user: ClerkUser) {
	const email = user.email_addresses.find(({ id }) => id === user.primary_email_address_id);
	if (!email) return null;
	const createdAt = new Date(user.created_at).toISOString();
	return {
		sql: INSERT,
		params: [
			user.id,
			[user.first_name, user.last_name].filter(Boolean).join(' '),
			email.email_address.toLowerCase(),
			email.verification?.status === 'verified' ? '1' : '0',
			createdAt,
			createdAt,
		],
	};
}

async function fetchUsers(key: string) {
	const users: ClerkUser[] = [];
	for (;;) {
		const response = await fetch(
			`https://api.clerk.com/v1/users?limit=${PAGE_SIZE}&offset=${users.length}&order_by=%2Bcreated_at`,
			{ headers: { Authorization: `Bearer ${key}` } },
		);
		if (!response.ok) throw new Error(`Clerk answered ${response.status}`);
		const page: ClerkUser[] = await response.json();
		users.push(...page);
		if (page.length < PAGE_SIZE) return users;
	}
}

function query(databaseId: string, isLocal: boolean, options: string[]) {
	const args = ['exec', 'cf', 'd1', 'raw', databaseId, ...options, ...(isLocal ? ['--local'] : [])];
	return execFileSync('pnpm', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

if (import.meta.main) {
	const flags = process.argv.slice(2);
	const databaseId = flags.find((flag) => !flag.startsWith('--'));
	const key = process.env.CLERK_SECRET_KEY;
	if (!databaseId) throw new Error('Pass the ID of the database to copy to');
	if (!key) throw new Error('CLERK_SECRET_KEY is not set. Run this with "infisical run".');

	const users = await fetchUsers(key);
	const statements = users.map(toStatement).filter((statement) => statement !== null);
	console.log(`${users.length} accounts in Clerk, ${statements.length} with an email address`);

	if (flags.includes('--apply')) {
		const isLocal = flags.includes('--local');
		for (let i = 0; i < statements.length; i += 50) {
			query(databaseId, isLocal, ['--batch', JSON.stringify(statements.slice(i, i + 50))]);
		}
		console.log(
			query(databaseId, isLocal, ['--sql', 'SELECT COUNT(*) AS accounts FROM "user"', '--quiet']),
		);
	}
}
