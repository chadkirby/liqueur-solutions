import { describe, it, expect, beforeEach } from 'vitest';
import { Mixture } from './mixture.js';
import { solver, solveMassForVolume } from './solver.js';
import { citrusFactory, newPreservative, newSpirit } from './mixture-factories.js';
import { SubstanceComponent } from './ingredients/substance-component.js';
import type { SubstanceId } from './ingredients/substances.js';
import type { SolverTarget } from './mixture-types.js';

describe('Mixture', () => {
	let mixture: Mixture;
	let initialAnalysis: SolverTarget;

	beforeEach(() => {
		mixture = newSpirit(100, 40).addIngredient({
			name: 'sugar',
			mass: 50,
			item: SubstanceComponent.new('sucrose'),
		});
		initialAnalysis = {
			volume: mixture.volume,
			abv: mixture.abv,
			brix: mixture.brix,
			pH: mixture.pH,
		};
	});

	it('should solve for abv', () => {
		const result = solver(mixture, {
			volume: initialAnalysis.volume,
			pH: initialAnalysis.pH,
			abv: 50,
			brix: initialAnalysis.brix,
		}).setVolume(initialAnalysis.volume);

		expect(result.volume, 'volume').toBeCloseTo(initialAnalysis.volume, 1);
		expect(result.abv, 'abv').toBeCloseTo(50, 1);
		expect(result.brix, 'brix').toBeCloseTo(initialAnalysis.brix, 1);

		{
			const result = solver(mixture, {
				volume: initialAnalysis.volume,
				pH: initialAnalysis.pH,
				abv: 25,
				brix: initialAnalysis.brix,
			}).setVolume(initialAnalysis.volume);

			expect(result.volume, 'volume').toBeCloseTo(initialAnalysis.volume, 1);
			expect(result.abv, 'abv').toBeCloseTo(25, 1);
			expect(result.brix, 'brix').toBeCloseTo(initialAnalysis.brix, 1);
		}
	});

	it('should solve for brix', () => {
		const result = solver(mixture, {
			volume: initialAnalysis.volume,
			pH: initialAnalysis.pH,
			abv: initialAnalysis.abv,
			brix: 25,
		});

		// Assert
		expect(result.volume).toBeCloseTo(initialAnalysis.volume, 1);
		expect(result.abv).toBeCloseTo(initialAnalysis.abv, 1);
		expect(result.brix).toBeCloseTo(25, 1);
	});

	it('should solve for pH', () => {
		mixture.addIngredient({
			id: 'citric-acid',
			name: 'citric acid',
			mass: 1,
			item: SubstanceComponent.new('citric-acid'),
		});
		mixture.setVolume(1000);
		const result = solver(mixture, {
			volume: 1000,
			pH: 3.5,
			abv: initialAnalysis.abv,
			brix: initialAnalysis.brix,
		});
		expect(result.volume).toBeCloseTo(1000, 1);
		expect(result.abv).toBeCloseTo(initialAnalysis.abv, 1);
		expect(result.brix).toBeCloseTo(initialAnalysis.brix, 1);
		expect(result.pH).toBeCloseTo(3.5, 1);
		expect(result.getIngredient('citric-acid')!.mass).toBeCloseTo(0.1, 0.1);
	});

	it('should solve for pH with a conjugate base present', () => {
		mixture.setVolume(998);
		mixture
			.addIngredient({
				id: 'citric-acid',
				name: 'citric acid',
				mass: 10,
				item: SubstanceComponent.new('citric-acid'),
			})
			.addIngredient({
				id: 'citrate',
				name: 'citrate',
				mass: 1,
				item: SubstanceComponent.new('sodium-citrate'),
			});
		const result = solver(mixture, {
			volume: 1000,
			pH: 3.5,
			abv: initialAnalysis.abv,
			brix: initialAnalysis.brix,
		});
		expect(result.volume).toBeCloseTo(1000, 1);
		expect(result.abv).toBeCloseTo(initialAnalysis.abv, 1);
		expect(result.brix).toBeCloseTo(initialAnalysis.brix, 1);
		expect(result.pH).toBeCloseTo(3.5, 1);
	});
});

describe('changing abv or brix keeps the acidity', () => {
	const makeLiqueur = (...extras: [SubstanceId, number][]) =>
		new Mixture(undefined, [
			{ name: 'spirit', mass: 500, item: newSpirit(500, 40) },
			{ name: 'sugar', mass: 180, item: SubstanceComponent.new('sucrose') },
			{ name: 'water', mass: 200, item: SubstanceComponent.new('water') },
			...extras.map(([id, mass]) => ({ id, name: id, mass, item: SubstanceComponent.new(id) })),
		]);

	it.each<{ extras: [SubstanceId, number][] }>([
		{ extras: [['citric-acid', 4]] },
		{
			extras: [
				['citric-acid', 4],
				['sodium-citrate', 2],
			],
		},
		// has a pH above 7 that barely depends on its concentration
		{ extras: [['sodium-bicarbonate', 2]] },
	])('with $extras', ({ extras }) => {
		const mixture = makeLiqueur(...extras);
		const { abv, brix, volume } = mixture;
		const check = (edited: Mixture) => {
			expect(edited.volume).toBeCloseTo(volume, 0);
			for (const [id, mass] of extras) {
				expect(edited.getIngredient(id)!.mass / mass, id).toBeCloseTo(1, 2);
			}
		};
		check(mixture.clone().setAbv(abv - 5)!);
		check(mixture.clone().setBrix(brix + 1)!);
	});

	it('with citrus juice and a preservative solution', () => {
		const mixture = makeLiqueur();
		const juice = citrusFactory.lemon(30);
		const preservative = newPreservative(5);
		mixture.addIngredient({ name: 'lemon', mass: juice.mass, item: juice });
		mixture.addIngredient({
			name: 'preservative',
			mass: preservative.mass,
			item: preservative,
		});
		const edited = mixture.clone().setAbv(mixture.abv - 5)!;
		for (const { id, mass } of [juice, preservative]) {
			expect(edited.getIngredientMass(id) / mass).toBeCloseTo(1, 2);
		}
	});
});

describe('a buffered ingredient alongside another acid', () => {
	it('keeps the amount of both when abv changes', () => {
		const buffer = new Mixture(undefined, [
			{ name: 'water', mass: 20, item: SubstanceComponent.new('water') },
			{ name: 'acid', mass: 2, item: SubstanceComponent.new('citric-acid') },
			{ name: 'base', mass: 2, item: SubstanceComponent.new('sodium-citrate') },
		]);
		const mixture = new Mixture(undefined, [
			{ name: 'spirit', mass: 500, item: newSpirit(500, 40) },
			{ name: 'sugar', mass: 180, item: SubstanceComponent.new('sucrose') },
			{ name: 'water', mass: 200, item: SubstanceComponent.new('water') },
			{ name: 'buffer', mass: buffer.mass, item: buffer },
			{ id: 'malic', name: 'malic', mass: 3, item: SubstanceComponent.new('malic-acid') },
		]);
		const edited = mixture.clone().setAbv(mixture.abv - 10)!;
		const bufferScale = edited.getIngredientMass(buffer.id) / buffer.mass;
		const malicScale = edited.getIngredientMass('malic') / 3;
		expect(malicScale).toBeCloseTo(1, 2);
		// both have to change by exactly the same amount
		expect(bufferScale / malicScale).toBeCloseTo(1, 6);
	});
});

describe('when similar ingredients have to change separately', () => {
	it.each<[string, SubstanceId[]]>([
		['citric acid', ['citric-acid']],
		['citric acid and its salt', ['citric-acid', 'sodium-citrate']],
		['only the salt', ['sodium-citrate']],
	])('does not trade lemon juice for %s', (_, acids) => {
		const lemon = citrusFactory.lemon(60);
		const mixture = new Mixture()
			.addIngredient({ name: 'vodka', mass: 200, item: newSpirit(100, 40) })
			.addIngredient({ name: 'grain alcohol', mass: 50, item: newSpirit(100, 95) })
			.addIngredient({ name: 'sugar', mass: 80, item: SubstanceComponent.new('sucrose') })
			.addIngredient({ name: 'lemon', mass: lemon.mass, item: lemon });
		for (const id of acids) {
			mixture.addIngredient({ id, name: id, mass: 3, item: SubstanceComponent.new(id) });
		}
		const edited = mixture.clone().setAbv(mixture.abv + 1)!;
		expect(edited.abv).toBeCloseTo(mixture.abv + 1, 3);
		const lemonScale = edited.getIngredientMass(lemon.id) / lemon.mass;
		for (const id of acids) {
			expect(edited.getIngredientMass(id) / 3).toBeCloseTo(lemonScale, 6);
		}
		expect(Math.abs(edited.pH - mixture.pH)).toBeLessThan(0.05);
	});
});

describe('proportions', () => {
	const makeMixture = (...ingredients: [name: string, mass: number, item: SolverItem][]) =>
		new Mixture(
			undefined,
			ingredients.map(([name, mass, item]) => ({ id: name, name, mass, item })),
		);
	type SolverItem = Mixture | SubstanceComponent;
	const massOf = (mixture: Mixture, name: string) =>
		[...mixture.eachIngredient()].find(({ ingredient }) => ingredient.name === name)!.mass;
	const spirit = (abv: number) => newSpirit(100, abv);

	it('makes 500 ml at 20% ABV and 20 Brix from vodka, sugar and water', () => {
		const mixture = makeMixture(
			['vodka', 100, spirit(40)],
			['sugar', 100, SubstanceComponent.new('sucrose')],
			['water', 100, SubstanceComponent.new('water')],
		);
		const result = solver(mixture, { volume: 500, abv: 20, brix: 20, pH: mixture.pH });
		expect(result.volume).toBeCloseTo(500, 2);
		expect(result.abv).toBeCloseTo(20, 3);
		expect(result.brix).toBeCloseTo(20, 3);
		expect(massOf(result, 'vodka')).toBeCloseTo(236.9, 1);
		expect(massOf(result, 'sugar')).toBeCloseTo(104.5, 1);
		expect(massOf(result, 'water')).toBeCloseTo(181.2, 1);
	});

	it('keeps the ratio between two sweeteners', () => {
		const mixture = makeMixture(
			['vodka', 100, spirit(40)],
			['sucrose', 20, SubstanceComponent.new('sucrose')],
			['allulose', 60, SubstanceComponent.new('allulose')],
			['water', 100, SubstanceComponent.new('water')],
		);
		const result = mixture.clone().setBrix(mixture.brix + 5)!;
		expect(massOf(result, 'sucrose')).toBeGreaterThan(20);
		expect(massOf(result, 'allulose') / massOf(result, 'sucrose')).toBeCloseTo(3, 6);
	});

	it('does not dilute with an ingredient that has no bearing on the targets', () => {
		const mixture = makeMixture(
			['vodka', 300, spirit(40)],
			['sugar', 100, SubstanceComponent.new('sucrose')],
			['water', 100, SubstanceComponent.new('water')],
			['salt', 2, SubstanceComponent.new('sodium-chloride')],
		);
		expect(massOf(mixture.clone().setAbv(20)!, 'salt')).toBeCloseTo(2, 2);
	});

	it('balances two spirits when there is no water to dilute them with', () => {
		const mixture = makeMixture(['vodka', 100, spirit(40)], ['grain alcohol', 100, spirit(95)]);
		const { volume, pH } = mixture;
		const result = solver(mixture, { volume, abv: 50, brix: 0, pH });
		expect(result.abv).toBeCloseTo(50, 3);
		expect(result.volume).toBeCloseTo(volume, 3);
		expect(massOf(result, 'vodka')).toBeGreaterThan(massOf(result, 'grain alcohol'));
	});

	it('rejects a strength that the ingredients can not reach at that sweetness', () => {
		const mixture = makeMixture(
			['vodka', 100, spirit(40)],
			['sugar', 100, SubstanceComponent.new('sucrose')],
			['water', 100, SubstanceComponent.new('water')],
		);
		const solve = (abv: number) => solver(mixture, { volume: 500, abv, brix: 20, pH: mixture.pH });
		// With no water at all, it would be about 34.75%
		expect(solve(34.7).abv).toBeCloseTo(34.7, 3);
		expect(() => solve(34.8)).toThrow('Failed to converge');
	});
});

describe('starting far from the targets', () => {
	const make = (vodka: number, sugar: number, water: number, acid?: number) => {
		const mixture = new Mixture()
			.addIngredient({ name: 'vodka', mass: vodka, item: newSpirit(100, 40) })
			.addIngredient({ name: 'sugar', mass: sugar, item: SubstanceComponent.new('sucrose') })
			.addIngredient({ name: 'water', mass: water, item: SubstanceComponent.new('water') });
		if (acid === undefined) return mixture;
		const item = SubstanceComponent.new('citric-acid');
		return mixture.addIngredient({ name: 'acid', mass: acid, item });
	};
	const getMasses = (mixture: Mixture) => [...mixture.eachIngredient()].map(({ mass }) => mass);

	it.each([
		['a similar amount of each', 95, 159, 100],
		['hardly any vodka and a lot of sugar', 0.95, 2000, 10],
		['practically no water', 1400, 2600, 0.0002],
	])('reaches the same answer from %s', (_, vodka, sugar, water) => {
		const mixture = make(vodka, sugar, water);
		const result = solver(mixture, { volume: 500, abv: 20, brix: 20, pH: mixture.pH });
		[236.92, 104.53, 181.2].forEach((mass, i) => expect(getMasses(result)[i]).toBeCloseTo(mass, 1));
	});

	it.each([
		['more acid than anything else', 84, 47, 1.5, 960],
		['less acid', 19, 52, 1.3, 29],
		['practically no water', 2, 230, 0.00003, 0.03],
	])('reaches the same pH from %s', (_, vodka, sugar, water, acid) => {
		const mixture = make(vodka, sugar, water, acid);
		const result = solver(mixture, { volume: 500, abv: 20, brix: 20, pH: 3.2 });
		expect(result.pH).toBeCloseTo(3.2, 3);
		[236.92, 104.55, 181.12, 0.17].forEach((mass, i) =>
			expect(getMasses(result)[i]).toBeCloseTo(mass, 1),
		);
	});
});

describe('a spirit with only ethanol and water', () => {
	const spirit = newSpirit(100, 40);

	it('does not ignore a pH that it cannot reach', () => {
		const targets = { volume: 100, abv: 40, brix: 0, pH: 3 };
		expect(() => solver(spirit, targets)).toThrow('Failed to converge');
	});

	it('does not accept a volume of 0', () => {
		const targets = { volume: 0, abv: 40, brix: 0, pH: spirit.pH };
		expect(() => solver(spirit, targets)).toThrow('Target volume must be greater than 0');
	});
});

describe('target pH range', () => {
	const makeBase = () =>
		new Mixture(undefined, [
			{ name: 'water', mass: 1000, item: SubstanceComponent.new('water') },
			{ name: 'benzoate', mass: 1, item: SubstanceComponent.new('sodium-benzoate') },
		]);
	const solveForPh = (pH: number) => {
		const mixture = makeBase();
		return solver(mixture, { volume: mixture.volume, abv: 0, brix: 0, pH });
	};

	it('solves for a pH above 7', () => {
		const target = makeBase().pH + 0.1;
		expect(target).toBeGreaterThan(7);
		expect(solveForPh(target).pH).toBeCloseTo(target, 3);
	});

	it.each([-0.1, 14.1, NaN])('rejects %f', (pH) => {
		expect(() => solveForPh(pH)).toThrow('Target pH must be between 0 and 14');
	});
});

describe('targets that make no sense', () => {
	const mixture = new Mixture()
		.addIngredient({ name: 'vodka', mass: 200, item: newSpirit(100, 40) })
		.addIngredient({ name: 'sugar', mass: 50, item: SubstanceComponent.new('sucrose') });
	const { abv, brix, pH, volume } = mixture;

	it.each([
		[{ volume: 0 }, 'Target volume must be greater than 0'],
		[{ volume: -10 }, 'Target volume must be greater than 0'],
		[{ volume: NaN }, 'Target volume must be greater than 0'],
		[{ abv: 101 }, 'Target ABV must be between 0 and 100'],
		[{ abv: NaN }, 'Target ABV must be between 0 and 100'],
		[{ brix: -1 }, 'Target Brix must be between 0 and 100'],
		[{ brix: NaN }, 'Target Brix must be between 0 and 100'],
	])('rejects %o', (target, message) => {
		expect(() => solver(mixture, { abv, brix, pH, volume, ...target })).toThrow(message);
	});

	it('rejects a mixture that has nothing to change', () => {
		const salt = new Mixture().addIngredient({
			name: 'salt',
			mass: 10,
			item: SubstanceComponent.new('sodium-chloride'),
		});
		expect(() => solver(salt, { abv: 10, brix: 0, pH: salt.pH, volume: 100 })).toThrow(
			'Failed to converge',
		);
	});
});

describe('setVolume', () => {
	it('should handle ethanol-water mixtures correctly', () => {
		// 40% ABV mixture
		const mixture = newSpirit(100, 40);
		expect(mixture.volume).toBeCloseTo(100, 3);
		expect(mixture.abv).toBeCloseTo(40, 3);

		mixture.setIngredientMass(solveMassForVolume(mixture, 50));

		// Volume should be exactly 50
		expect(mixture.volume).toBeCloseTo(50, 3);
		// Proportions should be maintained
		expect(mixture.abv).toBeCloseTo(40, 3);
	});

	it('should handle scaling up', () => {
		const mixture = newSpirit(50, 40);

		mixture.setIngredientMass(solveMassForVolume(mixture, 100));
		expect(mixture.volume).toBeCloseTo(100, 3);
	});

	it('should handle scaling down', () => {
		const mixture = newSpirit(100, 40);

		mixture.setIngredientMass(solveMassForVolume(mixture, 50));
		expect(mixture.volume).toBeCloseTo(50, 3);
	});

	it('should handle tiny volume changes', () => {
		const mixture = newSpirit(100, 40);

		mixture.setIngredientMass(solveMassForVolume(mixture, 99.9));
		expect(mixture.volume).toBeCloseTo(99.9, 3);
	});
});
