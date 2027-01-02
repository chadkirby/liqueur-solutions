import type { IngredientItemData } from './data-format.js';
import { getIdPrefix } from './ingredients/citrus-ids.js';

type Row = IngredientItemData;
type Child = { id: string; mass: number; name: string };

const childrenOf = ({ item }: Row): Child[] => ('ingredients' in item ? item.ingredients : []);

/**
 * Until January 2027, adding a saved mixture to another one gave new IDs to the mixtures inside it,
 * such as spirits, but not to the list they are in. All of it was stored, but couldn't be opened.
 * This gives those mixtures the IDs that the list has.
 * @returns null if it isn't certain which mixture goes where
 */
export function reconnectIngredients(rootId: string, rows: Row[]): Row[] | null {
	const byId = new Map(rows.map((row) => [row.id, row]));
	const listed = rows.flatMap(childrenOf);
	const listedIds = new Set(listed.map(({ id }) => id));
	let missing = listed.filter(({ id }) => !byId.has(id));
	let loose = rows.filter((row) => 'ingredients' in row.item && !listedIds.has(row.id));
	loose = loose.filter(({ id }) => id !== rootId);
	if (!missing.length || missing.length !== loose.length) return null;

	/** What a mixture is made of, without the IDs, except those of mixtures that are missing */
	function contentsOf(row: Row, parents: Row[] = []): unknown {
		if (!('ingredients' in row.item)) return row.item;
		if (parents.includes(row)) return row.id; // It's inside itself, which isTree() refuses
		return row.item.ingredients.map(({ id, mass, name }) => {
			const child = byId.get(id);
			return [name, mass, child ? contentsOf(child, [...parents, row]) : id];
		});
	}

	const newIds = new Map<string, string>();
	function connect(child: Child, row: Row) {
		newIds.set(row.id, child.id);
		missing = missing.filter((other) => other !== child);
		loose = loose.filter((other) => other !== row);
	}

	const hasSamePrefix = (child: Child, row: Row) => getIdPrefix(child.id) === getIdPrefix(row.id);
	// A mixture weighs what the list says, unless its amount was changed afterwards
	for (const child of missing) {
		const matches = loose.filter((row) => {
			const mass = childrenOf(row).reduce((sum, { mass }) => sum + mass, 0);
			return hasSamePrefix(child, row) && Math.abs(mass - child.mass) <= child.mass * 1e-6;
		});
		const contents = new Set(matches.map((row) => JSON.stringify(contentsOf(row))));
		if (contents.size === 1) connect(child, matches[0]);
	}
	// There is only one place left for the last one
	if (missing.length === 1 && hasSamePrefix(missing[0], loose[0])) connect(missing[0], loose[0]);
	if (missing.length) return null;

	const connected = rows.map((row) => ({ ...row, id: newIds.get(row.id) ?? row.id }));
	return isTree(rootId, connected) ? connected : null;
}

/** Whether every row is in the mixture exactly once, so that no mixture is inside itself. */
function isTree(rootId: string, rows: Row[]) {
	const byId = new Map(rows.map((row) => [row.id, row]));
	const seen = new Set<string>();
	const queue = [rootId];
	for (const id of queue) {
		const row = byId.get(id);
		if (!row || seen.has(id)) return false;
		seen.add(id);
		queue.push(...childrenOf(row).map((child) => child.id));
	}
	return seen.size === rows.length;
}
