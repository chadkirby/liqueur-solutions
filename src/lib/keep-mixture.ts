import { goto } from '$app/navigation';
import { PUBLIC_SIGN_IN } from '$app/env/public';
import { account, authClient } from './account.svelte.js';
import { persistenceContext } from './persistence.js';
import { isStorageId, type StorageId } from './storage-id.js';

/** The mixture someone wanted to keep when they were asked to create an account, in this tab */
const PENDING_KEY = 'mixture-to-keep';

/**
 * Keep a mixture, or stop keeping it. Keeping takes an account, so someone who is signed out is
 * asked to create one first. Once they're in, keepPendingMixture() finishes the job.
 */
export async function toggleStar(id: StorageId) {
	const stored = persistenceContext.mixtureFiles?.findOne({ id }, { reactive: false });
	if (PUBLIC_SIGN_IN === 'better-auth' && stored && !stored.starred && !(await isSignedIn())) {
		sessionStorage.setItem(PENDING_KEY, id);
		await goto(`/sign-up?next=${encodeURIComponent(`/${id}/edit`)}`);
		return;
	}
	await persistenceContext.toggleStar(id);
}

async function isSignedIn() {
	if (account.user) return true;
	// The app may have only just opened, and not know yet
	const { data } = await authClient.getSession();
	return !!data;
}

/** The name of the mixture that will be kept after signing in, if there is one */
export async function pendingMixtureName(): Promise<string | undefined> {
	const id = sessionStorage.getItem(PENDING_KEY);
	if (!id) return undefined;
	await persistenceContext.isReady();
	return persistenceContext.mixtureFiles?.findOne({ id }, { reactive: false })?.name;
}

export async function keepPendingMixture() {
	const id = sessionStorage.getItem(PENDING_KEY);
	forgetPendingMixture();
	if (!isStorageId(id)) return;
	await persistenceContext.isReady();
	const stored = persistenceContext.mixtureFiles?.findOne({ id }, { reactive: false });
	if (stored && !stored.starred) await persistenceContext.toggleStar(id);
}

/** For someone who goes to sign in some other way, so that it doesn't keep a mixture too */
export function forgetPendingMixture() {
	sessionStorage.removeItem(PENDING_KEY);
}
