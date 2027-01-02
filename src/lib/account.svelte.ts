import { passkeyClient } from '@better-auth/passkey/client';
import { emailOTPClient, lastLoginMethodClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/svelte';
import { browser } from '$app/env';

export const authClient = createAuthClient({
	plugins: [passkeyClient(), lastLoginMethodClient(), emailOTPClient()],
});

interface AccountUser {
	id: string;
	email: string;
}

const STORAGE_KEY = 'account';

function lastKnownUser(): AccountUser | null {
	if (!browser) return null;
	try {
		return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
	} catch {
		return null;
	}
}

let user = $state(lastKnownUser());
let isSignedOut = $state(false);

export const account = {
	/**
	 * Who is signed in. Until the server answers, and while offline, this is whoever was signed in
	 * last, so that the app works the same without a connection.
	 */
	get user() {
		return user;
	},
	/** Whether the server has said that nobody is signed in */
	get isSignedOut() {
		return isSignedOut;
	},
};

/**
 * Keep `account` up to date.
 * @param onChange called with the server's first answer, and again when someone signs in or out
 * @returns a function that stops it
 */
export function watchAccount(onChange: (user: AccountUser | null) => void) {
	let known: string | null | undefined;
	return authClient.useSession().subscribe(({ data, error, isPending }) => {
		if (isPending || error) return;
		user = data ? { id: data.user.id, email: data.user.email } : null;
		isSignedOut = !user;
		if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
		else localStorage.removeItem(STORAGE_KEY);
		const id = user?.id ?? null;
		if (id === known) return; // The session is fetched again now and then, usually unchanged
		known = id;
		onChange(user);
	});
}
