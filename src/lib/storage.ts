import prepareIndexedDB from '@signaldb/indexeddb';
import { browser } from '$app/env';

const PREFIX = 'signaldb-';
const databaseName = (name: string) => PREFIX + name;

/**
 * Open the IndexedDB database that holds one collection.
 *
 * People's saved mixtures are in databases that SignalDB 1 created: one for each collection, with
 * the prefix above, and the version and store name below. Changing any of them would leave those mixtures behind.
 */
export function openStorage(name: string) {
	if (!browser) return undefined; // There is no IndexedDB on the server, so keep data in memory
	return prepareIndexedDB({
		databaseName: databaseName(name),
		version: 1,
		schema: { items: [] },
	})<any, any>('items');
}

/** Delete a database. If it's open in another tab, the browser waits until that tab closes it. */
export function deleteStorage(name: string) {
	return new Promise<void>((resolve, reject) => {
		const request = indexedDB.deleteDatabase(databaseName(name));
		request.onsuccess = request.onblocked = () => resolve();
		request.onerror = () => reject(request.error);
	});
}

/** The names of the collections that have a database */
export async function storedNames() {
	const databases = await indexedDB.databases();
	return databases
		.map(({ name = '' }) => name)
		.filter((name) => name.startsWith(PREFIX))
		.map((name) => name.slice(PREFIX.length));
}
