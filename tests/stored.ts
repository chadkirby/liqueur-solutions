import type { Page } from '@playwright/test';

/**
 * Read what the app has saved in the browser. Saving takes a moment, so wait for a change to be
 * here before reloading the page.
 */
export function stored<T extends { id: string }>(page: Page, collection: string): Promise<T[]> {
	return page.evaluate(async (name) => {
		const db = await new Promise<IDBDatabase>((resolve) => {
			const request = indexedDB.open(`signaldb-${name}`);
			request.onsuccess = () => resolve(request.result);
		});
		const items = await new Promise<any[]>((resolve) => {
			const request = db.transaction('items').objectStore('items').getAll();
			request.onsuccess = () => resolve(request.result);
		});
		db.close();
		return items;
	}, collection);
}
