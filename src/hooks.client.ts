import type { HandleClientError } from '@sveltejs/kit/hooks';
import { rollbar } from '#lib/rollbar.ts';

export const handleError: HandleClientError = ({ error, event, kind }) => {
	// Don't report expected errors, such as 404s
	if (kind !== 'unknown' && error.status < 500) return;

	rollbar.error('Client error', {
		error,
		url: event.url.pathname,
	});

	// These already have a message
	if (kind !== 'unknown') return;

	return {
		message: (error as Error).message,
	};
};
