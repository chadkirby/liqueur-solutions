import type { HandleClientError } from '@sveltejs/kit/hooks';
import { rollbar } from '#lib/rollbar.ts';

export const handleError: HandleClientError = ({ error, event, kind }) => {
	// Expected errors, such as 404s, already have a status and message
	if (kind !== 'unknown') return;

	rollbar.error('Client error', {
		error,
		url: event.url.pathname,
	});

	return {
		message: (error as Error).message,
	};
};
