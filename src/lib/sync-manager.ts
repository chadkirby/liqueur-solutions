import { SyncManager } from '@signaldb/sync';
import { DefaultDataAdapter, EventEmitter } from '@signaldb/core';
import { openStorage } from './storage.js';

/** Without a limit, a stalled connection would keep everything that waits for a sync waiting */
const STALLED_NETWORK_MS = 15000;

const errorEmitter = new EventEmitter();
errorEmitter.on('error', (message: string) => {
	// display validation errors to the user
	console.error('Sync error: ' + message);
});

class AppSyncManager extends SyncManager<any, any, any> {
	/** Whether a collection has ever been synced in this browser, signed in now or not */
	async hasSynced(collectionName: string) {
		await this.isReady();
		return !!this.snapshots.findOne({ collectionName }, { reactive: false });
	}
}

export const syncManager = new AppSyncManager({
	autostart: false,
	debounceTime: 1000,
	dataAdapter: new DefaultDataAdapter({ storage: openStorage }),
	pull: async ({ apiPath }) => {
		console.log('Fetching cloud files from:', apiPath);
		const resp = await fetch(apiPath, { signal: AbortSignal.timeout(STALLED_NETWORK_MS) });
		// handle 404
		if (resp.status === 404) {
			console.error('FilesDb: Cloud files not found');
			return { items: [] };
		}
		if (!resp.ok) {
			throw new Error('FilesDb: Failed to fetch cloud files: ' + resp.statusText);
		}
		const items = await resp.json();

		return { items };
	},
	push: async ({ apiPath }, { changes }) => {
		console.log('Pushing changes to cloud:', apiPath, changes);
		const send = (method: 'PUT' | 'DELETE') => async (item: any) => {
			const response = await fetch(`${apiPath}/${item.id}`, {
				method,
				body: JSON.stringify(item),
				signal: AbortSignal.timeout(STALLED_NETWORK_MS),
			});
			if (response.ok) return;
			const message = await response.text();
			// Throwing keeps the changes, to send again on the next sync
			if (response.status === 401 || response.status >= 500) {
				throw new Error(`Failed to ${method} ${apiPath}/${item.id}: ${message}`);
			}
			// The server will never accept this change, so drop it
			errorEmitter.emit('error', message);
		};
		await Promise.all([...changes.added, ...changes.modified].map(send('PUT')));
		await Promise.all(changes.removed.map(send('DELETE')));
	},
});
