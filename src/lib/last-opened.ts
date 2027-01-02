const KEY = 'lastOpened';

/** The mixture last opened on this device. It may have been deleted since. */
export function getLastOpened(): string | undefined {
	return localStorage.getItem(KEY) ?? undefined;
}

export function setLastOpened(id: string) {
	localStorage.setItem(KEY, id);
}
