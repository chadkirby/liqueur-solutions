/**
 * Describe a mixture in the list by what the rest of the app shows: ABV and sweetness. Liqueurs are
 * stored with a description in proof and Brix.
 */
export function summarize(desc: string) {
	const [, proof, brix] = /^([\d.]+)\s*proof ([\d.]+)\s*ºBx liqueur$/.exec(desc) ?? [];
	if (!proof) return desc;
	// Whole numbers, because half of a rounded proof can be 0.1 off from the ABV in the editor
	return `${Math.round(Number(proof) / 2)}% ABV, ${Math.round(Number(brix))}% sweet`;
}

/** The day a mixture was last open, such as "today" or "Dec 28" */
export function describeDay(date: string, now = new Date(), locale?: string) {
	const then = new Date(date);
	const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	// Rounded, because a day is an hour longer or shorter when the clocks change
	const daysAgo = Math.round((startOfDay(now) - startOfDay(then)) / 86_400_000);
	if (daysAgo === 0) return 'today';
	if (daysAgo === 1) return 'yesterday';
	return then.toLocaleDateString(locale, {
		month: 'short',
		day: 'numeric',
		year: then.getFullYear() === now.getFullYear() ? undefined : 'numeric',
	});
}
