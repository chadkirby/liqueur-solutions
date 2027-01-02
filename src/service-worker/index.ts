/**
 * Lets the app open without a connection. Online, every page still comes from the network, so a new
 * version shows up the first time the app is opened after a deploy.
 */
import { version } from '$app/env';
import { immutable } from '$app/manifest';
import { self } from '$app/service-worker';

const CACHE = `app ${version}`;
/** Pages are rendered in the browser, so the HTML of any one of them can open all the others */
const SHELL = '/new';
const SLOW_NETWORK_MS = 2000;

const assets = new Set(immutable.map(({ path }) => new URL(path, self.location.origin).pathname));

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			await cache.addAll([new Request(SHELL, { cache: 'reload' }), ...assets]);
		})(),
	);
});

// This runs once the pages using the previous version have closed, so its files are safe to delete
self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			const names = await caches.keys();
			await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
		})(),
	);
});

async function fromCache(path: string) {
	return (await caches.open(CACHE)).match(path);
}

async function openPage(request: Request): Promise<Response> {
	const fromNetwork = fetch(request);
	let timer: number | undefined;
	const slow = new Promise<undefined>((resolve) => {
		timer = setTimeout(resolve, SLOW_NETWORK_MS);
	});
	const response = await Promise.race([fromNetwork, slow]).catch(() => undefined);
	clearTimeout(timer);
	fromNetwork.catch(() => {}); // It can still fail after the stored page has been used
	if (response && response.status < 500) return response;
	return (await fromCache(SHELL)) ?? fromNetwork;
}

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const { origin, pathname } = new URL(request.url);
	if (request.method !== 'GET' || origin !== self.location.origin) return;

	if (request.mode === 'navigate' && !pathname.startsWith('/api/')) {
		event.respondWith(openPage(request));
	} else if (assets.has(pathname)) {
		event.respondWith(fromCache(pathname).then((cached) => cached ?? fetch(request)));
	}
});
