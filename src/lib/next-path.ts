const AUTH_PAGES = ['/sign-in', '/sign-up', '/reset-password', '/add-passkey'];

/**
 * Where to go after signing in: the `next` in an address, if it's a page of this site. Links can come
 * from anywhere, so never follow one to another site.
 */
export function nextPath(
	url: Pick<URL, 'origin'> & { searchParams: Pick<URLSearchParams, 'get'> },
): string {
	const next = url.searchParams.get('next');
	if (!next?.startsWith('/')) return '/mixtures/latest';
	try {
		// Resolve it as the browser would, which reads "//", "/\" and "/<tab>/" as another site
		const target = new URL(next, url.origin);
		const path = target.pathname + target.search;
		const isHere = target.origin === url.origin && new URL(path, url.origin).origin === url.origin;
		if (isHere && !AUTH_PAGES.includes(target.pathname)) return path;
	} catch {
		// Not an address
	}
	return '/mixtures/latest';
}

export function withNext(page: string, next: string) {
	return `${page}?next=${encodeURIComponent(next)}`;
}
