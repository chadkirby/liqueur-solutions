/**
 * expect to be called with login?next=[url]
 */
export function load(args: { url: URL }) {
	const { url } = args;

	return {
		next: url.searchParams.get('next') || '/new',
	};
}
