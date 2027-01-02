import { MediaQuery } from 'svelte/reactivity';

/**
 * Whether the list of mixtures and the totals fit beside the editor. Narrower screens get the phone
 * layout.
 */
export const wideScreen = new MediaQuery('min-width: 1024px');
