import { customAlphabet, urlAlphabet } from 'nanoid';
import { SubstanceComponent } from './ingredients/substance-component.js';
import { solveMassForVolume, solver } from './solver.js';
import { brixToSyrupProportion, capitalize, format, round } from './utils.js';
import {
	isAcidId,
	isSweetenerId,
	type SubstanceId,
	sweetenerIds,
	Sweeteners,
} from './ingredients/substances.js';
import { getMixturePh } from './ph-solver.js';
import { citrusJuiceNames, getCitrusPrefix, getIdPrefix } from './ingredients/citrus-ids.js';
import { FancyIterator } from './iterator.js';
import {
	type CommonComponent,
	type DecoratedIngredient,
	type DecoratedSubstance,
	type EditableProperty,
	type InMemoryIngredientItem,
	type IngredientToAdd,
	type InMemoryIngredient,
	type MixtureAnalysis,
} from './mixture-types.js';
import {
	getIngredientHash,
	isMixtureData,
	isSubstanceData,
	type IngredientItemData,
} from './data-format.js';
import { reconnectIngredients } from './reconnect-ingredients.js';
import { UnsolvableError } from './unreachable-target.js';

export type MixtureEditKeys = 'brix' | 'abv' | 'volume' | 'mass' | 'pH';

const ethanolPureDensity = SubstanceComponent.new('ethanol').pureDensity;

/**
 * @property mass - The mass of the substance in the mixture
 * @property component - The substance component
 * @property ingredients - The mixture ingredients that contain the substance
 */
export type MappedSubstance = {
	mass: number;
	item: SubstanceComponent;
	ingredients: Array<{ ingredientId: string; mass: number }>;
};

export class Mixture implements CommonComponent {
	static deserialize(rootMixtureId: string, ingredientData: IngredientItemData[]): Mixture {
		try {
			return Mixture.build(rootMixtureId, ingredientData);
		} catch (error) {
			const reconnected = reconnectIngredients(rootMixtureId, ingredientData);
			if (!reconnected) throw error;
			return Mixture.build(rootMixtureId, reconnected);
		}
	}

	private static build(rootMixtureId: string, ingredientData: IngredientItemData[]): Mixture {
		const ingredients: Array<InMemoryIngredient> = [];

		const db = new Map(ingredientData.map(({ id, item }) => [id, item]));
		const mixtureData = db.get(rootMixtureId);
		if (!mixtureData || !isMixtureData(mixtureData)) {
			throw new Error(`Mixture ${rootMixtureId} not found in ingredientDb`);
		}
		for (const { id, mass, name } of mixtureData.ingredients) {
			const data = db.get(id);
			if (!data) {
				throw new Error(`Ingredient ${id} not found in ingredientDb`);
			}

			const item = isSubstanceData(data)
				? SubstanceComponent.fromStorageData(data)
				: Mixture.build(id, ingredientData);

			ingredients.push({
				id,
				mass,
				name,
				item,
			});
		}
		return new Mixture(rootMixtureId, ingredients);
	}

	constructor(
		private _id = componentId(),
		ingredients: IngredientToAdd[] = [],
	) {
		if (!_id) {
			throw new Error('Invalid id');
		}
		for (const ingredient of ingredients) {
			this.addIngredient(ingredient);
		}
	}

	private readonly _ingredientList: Array<InMemoryIngredient> = [];

	get size() {
		return this._ingredientList.length;
	}

	getIngredientHash(name: string) {
		return getIngredientHash({ name, desc: this.describe() }, this.serialize());
	}

	getIngredient(id: string) {
		return this._ingredientList.find((i) => i.id === id);
	}

	clone(): this {
		const data = this.serialize();
		return Mixture.deserialize(data[0].id, data) as this;
	}

	/**
	 * update our data to match another mixture (opposite of clone)
	 */
	updateFrom(other: Mixture) {
		// get the other ingredients before we empty out the list so that
		// nothing bad happens if we end up updating from the same mixture.
		const otherIngredientList = [...other.eachIngredient()];
		// empty the ingredient list
		this._ingredientList.splice(0, this._ingredientList.length);
		for (const { ingredient } of otherIngredientList) {
			const newIngredient = {
				...ingredient,
				item: ingredient.item.clone(),
			};
			this._ingredientList.push(newIngredient);
		}
		return this;
	}

	serialize(): IngredientItemData[] {
		return [
			{
				id: this.id,
				item: {
					ingredients: this._ingredientList.map(({ id, mass, name }) => ({
						id,
						mass,
						name,
					})),
				},
			},
			...this._ingredientList.flatMap(({ id, item }) => {
				if (item instanceof Mixture) {
					return item.serialize();
				}
				if (item instanceof SubstanceComponent) {
					return { id, item: item.serializeSubstanceData() };
				}
				throw new Error('Invalid ingredient');
			}),
		];
	}

	analyze(precision = 0): MixtureAnalysis {
		return {
			volume: round(this.volume, precision),
			mass: round(this.mass, precision),
			abv: round(this.abv, precision),
			brix: round(this.brix, precision),
			kcal: round(this.kcal, precision),
			proof: round(this.abv * 2, precision),
			equivalentSugarMass: round(this.equivalentSugarMass, precision),
			pH: round(this.pH, precision),
		};
	}

	analyzeIngredient(ingredientId: string, precision = 0): MixtureAnalysis {
		const ingredient = this.getIngredient(ingredientId);
		if (!ingredient) {
			throw new Error('Invalid ingredient');
		}
		const mass = this.getIngredientMass(ingredientId);
		const volume = this.getIngredientVolume(ingredientId);
		const abv = this.getIngredientAbv(ingredientId);
		const brix = this.getIngredientBrix(ingredientId);
		const kcal = ingredient.item.getKcal(mass);
		const equivalentSugarMass = ingredient.item.getEquivalentSugarMass(mass);
		return {
			volume: round(volume, precision),
			mass: round(mass, precision),
			abv: round(abv, precision),
			brix: round(brix, precision),
			kcal: round(kcal, precision),
			proof: round(abv * 2, precision),
			equivalentSugarMass: round(equivalentSugarMass, precision),
			pH: isMixture(ingredient.item) ? round(ingredient.item.getPH(), precision) : NaN,
		};
	}
	/**
	 * Add a quantity of an ingredient to the mixture and recompute
	 * proportions. It goes at the end, unless there is an index.
	 */
	addIngredient(ingredient: IngredientToAdd, index = this._ingredientList.length) {
		const id = isMixture(ingredient.item)
			? ingredient.item.id
			: ingredient.id
				? ingredient.id
				: componentId();
		const ingredientItem: InMemoryIngredient = {
			id,
			name: ingredient.name,
			item: ingredient.item,
			mass: ingredient.mass,
		};
		this._ingredientList.splice(index, 0, ingredientItem);
		return this;
	}

	removeIngredient(id: string) {
		const index = this._ingredientList.findIndex((i) => i.id === id);
		if (index > -1) {
			this._ingredientList.splice(index, 1);
			return true;
		}
		return false;
	}

	/**
	 * replace an ingredient with a new one (in the same position in the
	 * ingredients list)
	 */
	replaceIngredient(id: string, ingredient: IngredientToAdd) {
		const index = this._ingredientList.findIndex((x) => x.id === id);
		if (index === -1) {
			return false;
		}
		const newId = isMixture(ingredient.item)
			? ingredient.item.id
			: ingredient.id
				? ingredient.id
				: componentId();
		const newIngredient = {
			id: newId,
			name: ingredient.name,
			item: ingredient.item,
			mass: ingredient.mass,
		};
		this._ingredientList.splice(index, 1, newIngredient);

		return true;
	}

	replaceIngredientComponent(id: string, item: InMemoryIngredientItem) {
		const ingredient = this.getIngredient(id)!;
		if (ingredient) {
			ingredient.item = item;
			return true;
		}
		for (const ingredient of this._ingredientList) {
			if (ingredient.item instanceof Mixture) {
				if (ingredient.item.replaceIngredientComponent(id, item)) {
					return true;
				}
			}
		}
		return false;
	}

	get id() {
		return this._id;
	}

	get referenceMass() {
		return this.mass;
	}
	get mass() {
		return this.eachIngredient().reduce((acc, { mass }) => acc + mass, 0);
	}

	private _setMass(newMass: number) {
		if (newMass < 0) {
			throw new Error('Invalid mass');
		}
		const currentMass = this.mass;
		if (currentMass > 0) {
			const factor = newMass / currentMass;
			for (const { ingredient } of this.eachIngredient()) {
				this.scaleIngredientMass(ingredient.id, factor);
			}
		} else {
			// we expect that non-zero masses of the ingredients are encoded as negative
			// numbers, so we'll scale them up to the new mass
			const nonZeroMixtureMass = this._ingredientList.reduce(
				(acc, { mass }) => acc + Math.abs(mass),
				0,
			);
			for (const { ingredient } of this.eachIngredient()) {
				const nonZeroIngredientMass = Math.abs(ingredient.mass);
				this.setIngredientMass(
					(nonZeroIngredientMass / nonZeroMixtureMass) * newMass,
					ingredient.id,
				);
			}
		}
		return this;
	}

	getIngredientMass(ingredientId: string): number | -1 {
		if (ingredientId === this.id) {
			return this.mass;
		}
		const ingredient = this.getIngredient(ingredientId);
		if (ingredient) {
			return ingredient.mass < 0 ? 0 : ingredient.mass;
		}
		return -1;
	}

	scaleIngredientMass(ingredientId: string, factor: number) {
		const originalMass = this.getIngredientMass(ingredientId);
		const newMass = originalMass * factor;
		this.setIngredientMass(newMass, ingredientId);
		return this;
	}

	setIngredientMass(newMass: number, ingredientId = this.id): boolean {
		if (newMass < 0) {
			throw new Error('Invalid mass');
		}
		if (ingredientId === this.id) {
			return this._setMass(newMass) === this;
		}
		const ingredient = this.getIngredient(ingredientId);
		if (ingredient) {
			// if the new mass is tiny, we'll encode the current mass as
			// negative number so that we can scale it back up later
			ingredient.mass = newMass < 1e-6 ? -1 * Math.abs(ingredient.mass) : newMass;
			return true;
		}
		return false;
	}

	get label() {
		if (isSpirit(this)) return 'spirit';
		if (isSyrup(this)) return 'simple syrup';
		if (isLiqueur(this)) return 'liqueur';
		return 'mixture';
	}

	get ingredientIds() {
		return this._ingredientList.map((i) => i.id);
	}

	eachIngredient() {
		function* eachIngredient(this: Mixture): Generator<DecoratedIngredient> {
			for (const ingredient of this._ingredientList) {
				yield { ingredient, mass: this.getIngredientMass(ingredient.id) };
			}
		}

		return new FancyIterator(eachIngredient.apply(this));
	}

	get substances(): DecoratedSubstance[] {
		return [...this.eachSubstance()];
	}

	eachSubstance() {
		return new FancyIterator(this._eachSubstance());
	}

	private *_eachSubstance(): Generator<DecoratedSubstance> {
		for (const { ingredient, mass: ingredientMass } of this.eachIngredient()) {
			const item = ingredient.item;
			if (item instanceof SubstanceComponent) {
				yield {
					substanceId: item.substanceId,
					ingredientId: ingredient.id,
					mixtureId: this.id,
					item: item,
					mass: ingredientMass,
				};
			} else if (item instanceof Mixture) {
				const subMixture = item;
				for (const subSubstance of subMixture._eachSubstance()) {
					// the mass of the substance in this mixture is the proportion
					// of the sub-substance in the sub-mixture times the mass of
					// this ingredient
					yield {
						substanceId: subSubstance.substanceId,
						item: subSubstance.item,
						mass: (subSubstance.mass / subMixture.mass) * ingredientMass,
						ingredientId: ingredient.id,
						// the innermost mixture, so that we can recognize citrus juice
						// at any depth
						mixtureId: subSubstance.mixtureId,
					};
				}
			}
		}
	}

	describe(): string {
		if (isEmptyMixture(this)) {
			return 'Empty Mixture';
		}
		if (isSyrup(this)) {
			const sweeteners = this.eachSubstance()
				.filter((x) => Sweeteners.some((s) => s.id === x.substanceId))
				.sort(
					(a, b) => b.item.getEquivalentSugarMass(b.mass) - a.item.getEquivalentSugarMass(a.mass),
				);
			const summary = [
				brixToSyrupProportion(this.brix),
				`${sweeteners.map((s) => s.item.name).join('/')} syrup`,
			];
			return summary.join(' ').replace('sucrose syrup', 'simple syrup');
		}
		if (isSpirit(this)) {
			return `Spirit`;
		}
		if (isLiqueur(this)) {
			return `${format(this.proof, { unit: 'proof' })} ${format(this.brix, { unit: 'brix' })} liqueur`;
		}
		if (isCitrusMixture(this)) {
			const type = getCitrusPrefix(this.id);
			const name = citrusJuiceNames.find((n) => type?.includes(n)) ?? 'citrus';
			return `${capitalize(name)} juice`;
		}
		return this.eachIngredient()
			.map(({ ingredient }) => ingredient.item.describe())
			.join(', ');
	}

	updateIds() {
		this._id = `${getIdPrefix(this.id) ?? ''}${componentId()}`;
		for (const { ingredient } of this.eachIngredient()) {
			if (ingredient.item instanceof Mixture) {
				// A mixture's ID in the list has to be its own ID, or it can't be read again
				ingredient.id = ingredient.item.updateIds().id;
			} else {
				ingredient.id = `${getIdPrefix(ingredient.id) ?? ''}${componentId()}`;
			}
		}
		return this;
	}

	findIngredient(
		predicate: (item: InMemoryIngredient, i: number) => boolean = () => true,
	): InMemoryIngredient | undefined {
		let i = 0;
		for (const { ingredient } of this.eachIngredient()) {
			if (predicate(ingredient, i++)) return ingredient;
		}
		return undefined;
	}

	canEdit(key: EditableProperty): boolean {
		switch (key) {
			case 'brix':
				return this.eachSubstance().some((s) => sweetenerIds.includes(s.substanceId as any));
			case 'abv':
				return this.eachSubstance().some((s) => s.substanceId === 'ethanol');
			case 'volume':
			case 'mass':
				return true;
			case 'pH':
				return this.eachSubstance().some((x) => isAcidId(x.substanceId));
			default:
				key satisfies never;
				return false;
		}
	}

	/**
	 * Return a map of substances to their total mass in the mixture.
	 */
	makeSubstanceMap(sorted = false): Map<SubstanceId, MappedSubstance> {
		const substanceMap = new Map<SubstanceId, MappedSubstance>();

		for (const substance of this.eachSubstance()) {
			const { substanceId, ingredientId } = substance;
			const mapSubstance = substanceMap.get(substanceId)!;
			if (mapSubstance) {
				mapSubstance.mass += substance.mass;
				mapSubstance.ingredients.push({ ingredientId, mass: substance.mass });
			} else {
				substanceMap.set(substanceId, {
					mass: substance.mass,
					item: SubstanceComponent.new(substanceId),
					ingredients: [{ ingredientId, mass: substance.mass }],
				});
			}
		}
		return sorted
			? new Map([...substanceMap.entries()].sort(([, a], [, b]) => b.mass - a.mass))
			: substanceMap;
	}

	get abv() {
		return this.getAbv();
	}
	getAbv() {
		const ethanol = this.makeSubstanceMap().get('ethanol');
		if (!ethanol?.mass) return 0;
		const volume = this.volume;
		const ethanolVolume = ethanol.mass / ethanolPureDensity;
		const abv = (100 * ethanolVolume) / volume;
		return abv;
	}

	getIngredientAbv(ingredientId: string): number | -1 {
		const ingredient = this.getIngredient(ingredientId);
		if (ingredient) {
			return ingredient.item.getAbv();
		}
		return -1;
	}

	setAbv(targetAbv: number) {
		if (isClose(targetAbv, this.abv, 0.001)) return;
		const working = solver(this, {
			volume: this.volume,
			abv: targetAbv,
			brix: this.brix,
			pH: this.pH,
		});
		return this.updateFrom(working);
	}

	get proof() {
		return this.abv * 2;
	}

	/**
	 * Estimates the pH of the mixture from the balance of charges across all
	 * of its acids and salts.
	 *
	 * @returns The pH of the mixture.
	 */
	get pH() {
		return this.getPH();
	}
	getPH() {
		return getMixturePh(this.volume, this.substances);
	}

	setPH(newPH: number) {
		if (isClose(newPH, this.getPH(), 0.001)) return;
		const working = solver(this, {
			volume: this.volume,
			abv: this.abv,
			brix: this.brix,
			pH: newPH,
		});
		return this.updateFrom(working);
	}

	getDensity() {
		const totalMass = this.mass;
		if (totalMass === 0) return 0;
		// start with water, and add the difference that everything else makes
		let density = 1;
		for (const [substanceId, { mass, item }] of this.makeSubstanceMap()) {
			if (substanceId === 'water') continue;
			const weightPercent = Math.max(0, Math.min(1, mass / totalMass));
			density += item.partialSolutionDensity(weightPercent);
		}
		return density;
	}

	get volume() {
		return this.getVolume();
	}
	getVolume() {
		const density = this.getDensity();
		const volume = density !== 0 ? this.mass / density : 0;
		return volume;
	}

	setVolume(newVolume: number) {
		if (newVolume < 0) {
			throw new UnsolvableError('Invalid volume');
		}
		if (newVolume === 0) {
			this.setIngredientMass(0);
			return this;
		}
		const newMass = solveMassForVolume(this, newVolume);
		if (newMass < 0) {
			throw new UnsolvableError('Invalid volume');
		}
		if (this.setIngredientMass(newMass)) {
			return this;
		}
		throw new UnsolvableError("Can't set volume");
	}

	getIngredientVolume(ingredientId: string): number | -1 {
		const ingredient = this.getIngredient(ingredientId);
		if (ingredient && isSubstance(ingredient.item)) {
			const ingredientMass = this.getIngredientMass(ingredientId);
			const density = ingredient.item.pureDensity;
			return density === 0 ? 0 : ingredientMass / density;
		}
		if (ingredient && isMixture(ingredient.item)) {
			const ingredientMass = this.getIngredientMass(ingredientId);
			const density = ingredient.item.getDensity();
			return density === 0 ? 0 : ingredientMass / density;
		}
		return -1;
	}

	setIngredientVolume(ingredientId: string, newVolume: number): boolean {
		if (newVolume < 0) {
			throw new UnsolvableError('Invalid volume');
		}
		const ingredient = this.getIngredient(ingredientId);
		if (isSubstance(ingredient?.item)) {
			const ingredientDensity = ingredient.item.pureDensity;
			const newMass = newVolume * ingredientDensity;
			this.setIngredientMass(newMass, ingredientId);
			return true;
		}
		if (isMixture(ingredient?.item)) {
			// set the volume of the sub-mixture to the new volume, handling
			// cases where the sub-mixture is an ethanol solution
			const newMass = solveMassForVolume(ingredient.item, newVolume);
			if (newMass < 0) {
				throw new UnsolvableError("Can't set ingredient volume");
			}
			this.setIngredientMass(newMass, ingredientId);
			return true;
		}
		return false;
	}

	getWaterVolume(targetMass?: number): number {
		const factor = targetMass ? targetMass / this.mass : 1;
		let waterVolume = 0;
		for (const { item, mass } of this.eachSubstance()) {
			waterVolume += item.getWaterVolume(mass * factor);
		}
		return waterVolume;
	}

	get waterMass() {
		let waterMass = 0;
		for (const { item, mass } of this.eachSubstance()) {
			waterMass += item.getWaterMass(mass);
		}
		return waterMass;
	}
	getAlcoholVolume(targetMass?: number): number {
		const ethMass = this.getAlcoholMass(targetMass);
		return ethMass / ethanolPureDensity;
	}

	getAlcoholMass(targetMass?: number): number {
		const factor = targetMass ? targetMass / this.mass : 1;
		let alcoholMass = 0;
		for (const { mass } of this.eachSubstance().filter((s) => s.substanceId === 'ethanol')) {
			alcoholMass += mass * factor;
		}
		return alcoholMass;
	}

	setAlcoholMass(newAlcoholMass: number) {
		const currentAlcoholMass = this.getAlcoholMass();
		if (currentAlcoholMass === 0) {
			const spirits = this.eachIngredient()
				.filter(
					({ ingredient }) =>
						isSpirit(ingredient.item) ||
						(ingredient.item instanceof SubstanceComponent &&
							ingredient.item.substanceId === 'ethanol'),
				)
				.map(({ ingredient }) => ingredient);
			for (const spirit of spirits) {
				this.setIngredientMass(newAlcoholMass / spirits.length, spirit.id);
			}
		} else if (!isClose(currentAlcoholMass, newAlcoholMass, 0.001)) {
			const factor = newAlcoholMass / currentAlcoholMass;
			for (const { ingredient, mass } of this.eachIngredient()) {
				if (ingredient.item.getAlcoholMass(mass) > 0) {
					this.setIngredientMass(mass * factor, ingredient.id);
				}
			}
		}
		return this;
	}

	/** get the brix value of the mixture */
	get brix() {
		return this.getBrix();
	}
	getBrix() {
		return this.mass ? (100 * this.equivalentSugarMass) / this.mass : 0;
	}
	setBrix(newBrix: number) {
		if (isClose(newBrix, this.brix)) return;
		// change the ratio of sweetener to total mass
		const working = solver(this, {
			volume: this.volume,
			abv: this.abv,
			brix: newBrix,
			pH: this.pH,
		});
		return this.updateFrom(working);
	}

	getIngredientBrix(ingredientId: string): number | -1 {
		const ingredient = this.getIngredient(ingredientId);
		if (isMixture(ingredient?.item)) {
			return ingredient.item.brix;
		}
		if (ingredient) {
			const mass = this.getIngredientMass(ingredientId) || 1; // Sweetness doesn't depend on the mass
			return (100 * ingredient.item.getEquivalentSugarMass(mass)) / mass;
		}
		return -1;
	}

	get equivalentSugarMass() {
		return this.getEquivalentSugarMass();
	}
	getEquivalentSugarMass(_mass?: number) {
		let sugarMass = 0;
		for (const { item: component, mass } of this.eachSubstance()) {
			sugarMass += component.getEquivalentSugarMass(mass);
		}
		return sugarMass;
	}
	setEquivalentSugarMass(newSugarEquivalent: number) {
		const currentSugarEquivalent = this.equivalentSugarMass;
		if (currentSugarEquivalent === 0) {
			const sweeteners = this.eachIngredient()
				.filter(({ ingredient }) => isSweetener(ingredient.item))
				.map(({ ingredient }) => ingredient);
			for (const sweetener of sweeteners) {
				this.setIngredientMass(newSugarEquivalent / sweeteners.length, sweetener.id);
			}
		} else if (!isClose(currentSugarEquivalent, newSugarEquivalent)) {
			const factor = newSugarEquivalent / currentSugarEquivalent;
			for (const { ingredient, mass } of this.eachIngredient()) {
				if (ingredient.item.getEquivalentSugarMass(mass) > 0) {
					this.setIngredientMass(mass * factor, ingredient.id);
				}
			}
		}
		return this;
	}

	get kcal() {
		return this.getKcal();
	}
	getKcal(targetMass?: number) {
		const factor = targetMass ? targetMass / this.mass : 1;
		let kcal = 0;
		for (const { item: component, mass } of this.eachSubstance()) {
			kcal += component.getKcal(mass * factor);
		}
		return kcal;
	}

	get isValid(): boolean {
		return (
			this.eachSubstance().every((ig) => ig.item.isValid && ig.mass >= 0) &&
			this.eachIngredient().every(
				({ ingredient }) => ingredient.item.isValid && ingredient.mass >= 0,
			)
		);
	}
}

export type SubstanceItem = Mixture['substances'][number];

const nanoid = customAlphabet(urlAlphabet, 8);
export function componentId(): string {
	// return a random string
	return nanoid();
}

function isClose(a: number, b: number, delta = 0.01) {
	return Math.abs(a - b) < delta;
}

export function isMixture(thing: unknown): thing is Mixture {
	return thing instanceof Mixture;
}

export function isSubstance(thing: unknown): thing is SubstanceComponent {
	return thing instanceof SubstanceComponent;
}

export function isSpirit(thing: Mixture): boolean;
export function isSpirit(thing: InMemoryIngredientItem): thing is Mixture;
export function isSpirit(thing: InMemoryIngredientItem) {
	return (
		thing instanceof Mixture &&
		thing.size > 0 &&
		thing
			.eachSubstance()
			.every((x, i) => (i < 2 && x.substanceId === 'ethanol') || x.substanceId === 'water')
	);
}

export function isSweetenerMixture(mx: Mixture) {
	return mx.size > 0 && mx.eachSubstance().every((x) => isSweetenerId(x.substanceId));
}
export function isSweetenerSubstance(thing: InMemoryIngredientItem): thing is SubstanceComponent {
	return isSubstance(thing) && isSweetenerId(thing.substanceId);
}
export function isSweetener(thing: InMemoryIngredientItem) {
	if (isMixture(thing)) return isSweetenerMixture(thing);
	return isSweetenerSubstance(thing);
}

export function isSyrup(mx: Mixture) {
	return (
		mx.eachSubstance().some((x) => x.item.substanceId === 'water') &&
		mx.eachSubstance().some((x) => isSweetenerId(x.substanceId)) &&
		mx.eachSubstance().every((x) => x.substanceId === 'water' || isSweetenerId(x.substanceId))
	);
}

export function isLiqueur(mx: Mixture) {
	return mx.abv > 0 && mx.brix > 0;
}

export function isWaterSubstance(substance: SubstanceComponent) {
	return substance.substanceId === 'water';
}
export function isWaterMixture(mx: Mixture) {
	return mx.size > 0 && mx.eachSubstance().every((x) => isWaterSubstance(x.item));
}
export function isWater(thing: InMemoryIngredientItem) {
	if (isMixture(thing)) return isWaterMixture(thing);
	return isWaterSubstance(thing);
}

export function isAcidSubstance(
	substance: SubstanceComponent | null,
): substance is SubstanceComponent {
	if (!substance) return false;
	return isAcidId(substance.substanceId);
}

export function isCitrusMixture(mx: Mixture | null) {
	return mx !== null && getCitrusPrefix(mx.id) !== null;
}

export function isEmptyMixture(mx: Mixture): boolean {
	return mx.mass === 0;
}
