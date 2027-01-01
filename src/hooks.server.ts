import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { createClerkClient } from '@clerk/backend';
import { PUBLIC_CLERK_PUBLISHABLE_KEY } from '$app/env/public';
import { CLERK_SECRET_KEY } from '$app/env/private';

// Initialize Clerk backend client for server-side authentication
const clerkClient = createClerkClient({
	secretKey: CLERK_SECRET_KEY,
	publishableKey: PUBLIC_CLERK_PUBLISHABLE_KEY,
});

/**
 * Handle incoming requests, authenticate via Clerk, and populate locals.userId
 */
export const handle: Handle = async ({ event, resolve }) => {
	try {
		const authState = await clerkClient.authenticateRequest(event.request);
		const authObject = authState.toAuth();
		// Set userId in locals (undefined if not signed in)
		event.locals.userId = authObject?.userId ?? undefined;
	} catch (err) {
		console.error('Clerk authentication failed:', err);
		event.locals.userId = undefined;
	}

	return resolve(event);
};

export const handleError: HandleServerError = ({ error, event, kind }) => {
	if (kind !== 'unknown') {
		// These already have a status and message. Log server failures, but not 401s, 404s and so on.
		if (error.status >= 500) {
			console.error('Server error:', {
				status: error.status,
				message: error.message,
				url: event.url.pathname,
				method: event.request.method,
			});
		}
		return;
	}

	const e = error as Error;
	// Log to Cloudflare's built-in logging
	console.error('Server error:', {
		message: e.message,
		stack: e.stack,
		url: event.url.pathname,
		method: event.request.method,
	});

	return {
		message: 'Something went wrong!',
	};
};
