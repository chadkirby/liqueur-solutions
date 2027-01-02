import '@testing-library/jest-dom/vitest';

// jsdom has no media queries. Nothing matches, which gives the phone layout.
window.matchMedia ??= (media) =>
	Object.assign(new EventTarget(), {
		media,
		matches: false,
		onchange: null,
		addListener() {},
		removeListener() {},
	});
