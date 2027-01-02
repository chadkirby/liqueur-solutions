import { z } from 'zod/v4-mini';
import { zFileDataV2, zIngredientItem } from './data-format.js';
import { Mixture } from './mixture.js';
import { serializeToUrl } from './url-serialization.js';

const SHARE_WAIT_MS = 4000;

/** The copy of a mixture that a short link opens */
export const zShare = z.strictObject({
	name: z.string(),
	rootIngredientId: zFileDataV2.shape.rootIngredientId,
	ingredients: z.array(zIngredientItem),
});
export type Share = z.infer<typeof zShare>;

export interface ShareLink {
	url: string;
	/** Why it isn't a short link */
	problem?: 'signed-out' | 'failed';
}

/** Make a short link to a copy of the mixture, or a long one with the mixture in it if we can't. */
export async function createShareLink(name: string, mixture: Mixture): Promise<ShareLink> {
	const longUrl = serializeToUrl(name, mixture).toString();
	const share: Share = {
		name,
		rootIngredientId: mixture.id,
		ingredients: mixture.serialize(),
	};
	try {
		const response = await fetch('/api/shares', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(share),
			signal: AbortSignal.timeout(SHARE_WAIT_MS),
		});
		if (response.status === 401) return { url: longUrl, problem: 'signed-out' };
		if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
		const { id } = await response.json();
		return { url: new URL(`/s/${id}`, window.location.origin).toString() };
	} catch (error) {
		console.warn('Could not make a short link:', error);
		return { url: longUrl, problem: 'failed' };
	}
}

/** @returns null if there is no such link */
export async function loadShare(id: string): Promise<{ name: string; mixture: Mixture } | null> {
	const response = await fetch(`/api/shares/${encodeURIComponent(id)}`);
	if (response.status === 404) return null;
	if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
	const { name, rootIngredientId, ingredients } = zShare.parse(await response.json());
	return { name, mixture: Mixture.deserialize(rootIngredientId, ingredients) };
}
