import prepareIndexedDB from '@signaldb/indexeddb';
import { browser } from '$app/env';

/**
 * Open the IndexedDB database that holds one collection.
 *
 * People's saved mixtures are in databases that SignalDB 1 created: one for each collection, with
 * the prefix, version and store name below. Changing any of them would leave those mixtures behind.
 */
export function openStorage(name: string) {
	if (!browser) return undefined; // There is no IndexedDB on the server, so keep data in memory
	return prepareIndexedDB({
		databaseName: `signaldb-${name}`,
		version: 1,
		schema: { items: [] },
	})<any, any>('items');
}
