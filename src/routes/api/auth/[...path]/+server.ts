import { error, type RequestHandler } from '@sveltejs/kit';
import { PUBLIC_SIGN_IN } from '$app/env/public';
import { authFor } from '#lib/server/auth-for.js';

const handler: RequestHandler = ({ request, url }) => {
	if (PUBLIC_SIGN_IN !== 'better-auth') throw error(404, 'Not Found');
	return authFor(url).handler(request);
};

export const GET = handler;
export const POST = handler;
