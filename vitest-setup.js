import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// The real module only works where SvelteKit has started the app
vi.mock('$app/env/public', () => ({
	PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test',
	PUBLIC_SIGN_IN: 'better-auth',
	PUBLIC_GOOGLE_CLIENT_ID: '',
}));

// jsdom has no media queries. Nothing matches, which gives the phone layout. Server tests run without a window.
if (typeof window !== 'undefined') {
	window.matchMedia ??= (media) =>
		Object.assign(new EventTarget(), {
			media,
			matches: false,
			onchange: null,
			addListener() {},
			removeListener() {},
		});
}
