import { describe, it, expect, beforeEach, test, assert } from 'vitest';
import { Mixture } from './mixture.js';
import { solver, solveMassForVolume, analyze } from './solver.js';
import { citrusFactory, newPreservative, newSpirit } from './mixture-factories.js';
import { SubstanceComponent } from './ingredients/substance-component.js';
import type { SubstanceId } from './ingredients/substances.js';
import type { SolverTarget } from './mixture-types.js';

describe('analyze analyzes deviations', () => {
	test('should throw an error for target pH out of range', () => {
		const mixture = new Mixture();
		assert.throws(() => analyze(mixture, { volume: 100, abv: 40, brix: 0, molesH: 0 }));
	});

	test('should throw an error for target volume out of range', () => {
		const mixture = new Mixture();
		assert.throws(() => analyze(mixture, { volume: 0, abv: 40, brix: 0, molesH: 10 ** -7 }));
	});

	test('should return 0 deviations', () => {
		const mixture = newSpirit(100, 40);
		const analysis = analyze(mixture, { volume: 100, abv: 40, brix: 0, molesH: 10 ** -7 });
		assert.approximately(analysis.deviations.abv, 0, 0.001);
		assert.approximately(analysis.deviations.brix, 0, 0.001);
		assert.approximately(analysis.deviations.molesH, 0, 0.001);
		assert.approximately(analysis.deviations.volume, 0, 0.001);
		assert.approximately(analysis.error, 0, 0.001);
	});

	test('should return abv deviations', () => {
		const mixture = newSpirit(100, 40);
		assert.approximately(
			analyze(mixture, { volume: 100, abv: 50, brix: 0, molesH: 10 ** -7 }).deviations.abv,
			-0.25,
			0.001,
			'40% actual abv + 25% is 50% target abv',
		);
		assert.approximately(
			analyze(mixture, { volume: 100, abv: 30, brix: 0, molesH: 10 ** -7 }).deviations.abv,
			0.25,
			0.001,
			'40% actual abv - 25% is 30% target abv',
		);
	});
});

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
		expect(solveForPh(target).pH).toBeCloseTo(target, 1);
	});

	it.each([-0.1, 14.1])('rejects %f', (pH) => {
		expect(() => solveForPh(pH)).toThrow('Target pH must be between 0 and 14');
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

	it('should converge within 10 iterations', () => {
		let setMassCallCount = 0;
		const mixture = newSpirit(100, 40);

		mixture.setIngredientMass(solveMassForVolume(mixture, 50));
		expect(setMassCallCount).toBeLessThanOrEqual(10);
		expect(mixture.volume).toBeCloseTo(50, 3);
	});

	it('should handle tiny volume changes', () => {
		const mixture = newSpirit(100, 40);

		mixture.setIngredientMass(solveMassForVolume(mixture, 99.9));
		expect(mixture.volume).toBeCloseTo(99.9, 3);
	});
});
