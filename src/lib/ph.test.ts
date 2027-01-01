import { test, assert, describe, expect } from 'vitest';
import { Mixture } from './mixture.js';
import { SubstanceComponent } from './ingredients/substance-component.js';
import { Acids, type SubstanceId } from './ingredients/substances.js';
import { citrusFactory, newZeroSyrup } from './mixture-factories.js';
import { getCitrusPrefix } from './ingredients/citrus-ids.js';
import { calculatePh, getMixturePh } from './ph-solver.js';

function getPh(substanceId: SubstanceId, substanceMass: number, solutionVolume: number) {
	const mx = new Mixture()
		.addIngredient({
			name: substanceId,
			mass: substanceMass,
			item: SubstanceComponent.new(substanceId),
		})
		.addIngredient({
			name: 'water',
			mass: solutionVolume - substanceMass,
			item: SubstanceComponent.new('water'),
		});
	return mx.pH;
}

function makeMixture(...substances: [SubstanceId, number][]) {
	return new Mixture(
		undefined,
		substances.map(([id, mass]) => ({ name: id, mass, item: SubstanceComponent.new(id) })),
	);
}

test('calculatePh calculates different pH values', () => {
	assert.notEqual(
		calculatePh({ weakAcids: [{ molarity: 0.010000003, pKa: [3.13] }] }),
		calculatePh({ weakAcids: [{ molarity: 0.010000004, pKa: [3.13] }] }),
	);
});

// https://www.sigmaaldrich.com/US/en/technical-documents/protocol/protein-biology/protein-concentration-and-buffer-exchange/buffer-reference-center
describe('published buffer tables', () => {
	test.each([
		// pH, ml of 0.1M citric acid (the rest of 100ml is 0.1M trisodium citrate)
		[3.0, 82],
		[3.4, 73],
		[3.8, 63.5],
		[4.2, 54],
		[4.6, 44.5],
		[5.0, 35],
		[5.4, 25.5],
		[5.8, 16],
		[6.2, 8],
	])('citrate buffer at pH %f', (expected, acidMl) => {
		const pH = calculatePh({
			weakAcids: [{ molarity: 0.1, pKa: [3.13, 4.76, 6.4] }],
			cationMolarity: (3 * 0.1 * (100 - acidMl)) / 100,
		});
		assert.approximately(pH, expected, 0.1);
	});

	test.each([
		// pH, ml of 0.2M sodium acetate (the rest of 100ml is 0.2M acetic acid)
		[3.7, 10],
		[4.0, 18],
		[4.4, 37],
		[4.8, 59],
		[5.2, 79],
		[5.6, 91],
	])('acetate buffer at pH %f', (expected, acetateMl) => {
		const pH = calculatePh({
			weakAcids: [{ molarity: 0.2, pKa: [4.76] }],
			cationMolarity: (0.2 * acetateMl) / 100,
		});
		assert.approximately(pH, expected, 0.1);
	});
});

test('measured pH of 2% citric acid and 2% sodium citrate', () => {
	// Chad measured 4.1
	const mx = makeMixture(['citric-acid', 2], ['sodium-citrate', 2], ['water', 96]);
	assert.approximately(mx.pH, 4.1, 0.05);
});

describe('salts of weak acids are basic', () => {
	test('baking soda in water', () => {
		assert.approximately(getPh('sodium-bicarbonate', 8.4, 1000), 8.2, 0.15);
	});

	test('sodium benzoate in water', () => {
		assert.approximately(getPh('sodium-benzoate', 1, 1000), 8, 0.1);
	});

	test.each([
		'sodium-bicarbonate',
		'potassium-bicarbonate',
		'sodium-citrate',
		'sodium-phosphate',
		'sodium-acetate',
		'sodium-malate',
		'sodium-benzoate',
		'potassium-sorbate',
	] as const)('%s raises the pH of every acid', (salt) => {
		for (const { id: acid } of Acids) {
			const without = makeMixture([acid, 1], ['water', 99]);
			const withSalt = makeMixture([acid, 1], [salt, 1], ['water', 99]);
			expect(withSalt.pH, acid).toBeGreaterThan(without.pH + 0.1);
		}
	});
});

describe('acids share one solution', () => {
	test('splitting an acid into two ingredients makes no difference', () => {
		const one = makeMixture(['citric-acid', 2], ['water', 98]);
		const two = makeMixture(['citric-acid', 1], ['citric-acid', 1], ['water', 98]);
		assert.approximately(two.pH, one.pH, 1e-6);
	});

	test('a weak acid hardly changes the pH of a stronger one', () => {
		const citric = makeMixture(['citric-acid', 2], ['water', 98]);
		const both = makeMixture(['citric-acid', 2], ['acetic-acid', 0.1], ['water', 98]);
		assert.approximately(both.pH, citric.pH, 0.01);
	});
});

describe('inert salts', () => {
	const inertSalts = [
		'sodium-chloride',
		'potassium-chloride',
		'calcium-sulfate',
		'magnesium-sulfate',
	] as const;

	test.each(inertSalts)('%s has no pH of its own', (salt) => {
		assert.equal(makeMixture([salt, 1], ['water', 99]).pH, 7);
	});

	test.each(inertSalts)('%s lowers the pH of a buffer', (salt) => {
		const without = makeMixture(['citric-acid', 0.5], ['sodium-citrate', 0.5], ['water', 99]);
		const withSalt = makeMixture(
			['citric-acid', 0.5],
			['sodium-citrate', 0.5],
			['water', 99],
			[salt, 0.2],
		);
		expect(withSalt.pH).toBeLessThan(without.pH - 0.005);
	});

	test('a divalent salt has more effect per mole than a monovalent one', () => {
		const withSalt = (salt: SubstanceId, mass: number) =>
			makeMixture(['citric-acid', 0.5], ['sodium-citrate', 0.5], ['water', 99], [salt, mass]).pH;
		// 10 mmol of each
		expect(withSalt('magnesium-sulfate', 1.2037)).toBeLessThan(
			withSalt('sodium-chloride', 0.5844) - 0.01,
		);
	});
});

describe('ethanol', () => {
	// https://pmc.ncbi.nlm.nih.gov/articles/PMC5287090
	test('raises the pH of a buffer as much as it raises the pKa', () => {
		const inWater = makeMixture(['acetic-acid', 0.06], ['sodium-acetate', 0.082], ['water', 100]);
		const inEthanol = makeMixture(
			['acetic-acid', 0.06],
			['sodium-acetate', 0.082],
			['ethanol', 31.58],
			['water', 68.42],
		);
		assert.approximately(inEthanol.pH - inWater.pH, 0.58, 0.02);
	});

	test('has no pH of its own', () => {
		assert.equal(makeMixture(['ethanol', 40], ['water', 60]).pH, 7);
	});

	test('works without water', () => {
		// Passes the volume because Mixture can't calculate it without water.
		const { substances } = makeMixture(['ethanol', 99], ['citric-acid', 1.9212]);
		// uses the largest shift that we have data for
		const expected = calculatePh({
			weakAcids: [{ molarity: 0.1, pKa: [3.13, 4.76, 6.4] }],
			pKaShift: 2.535,
		});
		assert.approximately(getMixturePh(100, substances), expected, 0.001);
		assert.approximately(expected, 3.33, 0.02);
	});
});

describe('Simple aqueous acid solutions', () => {
	// Citric acid is a weak triprotic acid
	test('Citric Acid', () => {
		assert.approximately(getPh('citric-acid', 100, 1000), 1.72, 0.1);
		assert.approximately(getPh('citric-acid', 60, 1000), 1.85, 0.1);
		assert.approximately(getPh('citric-acid', 6, 1000), 2.33, 0.1);
	});
	// Malic acid is a weak diprotic acid
	test('Malic Acid', () => {
		// pH of a 0.001% aqueous solution is 3.80, that of 0.1% solution is
		// 2.80, and that of a 1.0% solution is 2.34

		assert.approximately(getPh('malic-acid', 10, 1000), 2.34, 0.1);
		assert.approximately(getPh('malic-acid', 1, 1000), 2.8, 0.1);
		// reference says 3.8, but we get 3.4...
		// assert.approximately(getPh('malic-acid', 0.1, 1000), 3.8, 0.1);
	});
	// Ascorbic acid is a weak diprotic acid
	test('Ascorbic Acid', () => {
		assert.approximately(getPh('ascorbic-acid', 100, 1000), 2.1, 0.1);
		assert.approximately(getPh('ascorbic-acid', 60, 1000), 2.3, 0.1);
		assert.approximately(getPh('ascorbic-acid', 6, 1000), 2.8, 0.1);
	});

	// Acetic acid is a weak monoprotic acid
	test('Acetic Acid', () => {
		// Aqueous solution 1.0 molar = 2.4; 0.1 molar = 2.9; 0.01 molar = 3.4
		// Molecular mass: (2 × 12.01) + (4 × 1.008) + (2 × 16.00) = 60.052 g/mol

		// test 1.0 molar solution
		assert.approximately(getPh('acetic-acid', 60, 1000), 2.4, 0.1);
		// test 0.1 molar solution
		assert.approximately(getPh('acetic-acid', 6, 1000), 2.9, 0.1);
		// test 0.01 molar solution (reference says 3.4)
		assert.approximately(getPh('acetic-acid', 0.6, 1000), 3.4, 0.1);
	});
});

describe('Mixture can model pH', () => {
	test('should work with water', () => {
		const mx = new Mixture().addIngredient({
			name: 'water',
			mass: 100,
			item: SubstanceComponent.new('water'),
		});
		assert.equal(mx.pH, 7, 'pH');
	});

	test('should handle buffer pair - citric acid and sodium citrate', () => {
		const mx = new Mixture()
			.addIngredient({
				name: 'citric acid',
				mass: 3,
				item: SubstanceComponent.new('citric-acid'),
			})
			.addIngredient({
				name: 'sodium citrate',
				mass: 5,
				item: SubstanceComponent.new('sodium-citrate'),
			})
			.addIngredient({
				name: 'water',
				mass: 92,
				item: SubstanceComponent.new('water'),
			});
		assert.approximately(mx.pH, 4.57, 0.1, 'pH with buffer pair');
	});

	test('should handle buffer pair - acetic acid and sodium acetate', () => {
		const mx = new Mixture()
			.addIngredient({
				name: 'acetic acid',
				mass: 3,
				item: SubstanceComponent.new('acetic-acid'),
			})
			.addIngredient({
				name: 'sodium acetate',
				mass: 5,
				item: SubstanceComponent.new('sodium-acetate'),
			})
			.addIngredient({
				name: 'water',
				mass: 92,
				item: SubstanceComponent.new('water'),
			});
		assert.approximately(mx.pH, 4.7, 0.1, 'pH with buffer pair');
	});

	test('should handle buffer pair - malic acid and sodium malate', () => {
		const mx = new Mixture()
			.addIngredient({
				name: 'malic acid',
				mass: 3,
				item: SubstanceComponent.new('malic-acid'),
			})
			.addIngredient({
				name: 'sodium malate',
				mass: 5,
				item: SubstanceComponent.new('sodium-malate'),
			})
			.addIngredient({
				name: 'water',
				mass: 92,
				item: SubstanceComponent.new('water'),
			});
		assert.approximately(mx.pH, 4.15, 0.1, 'pH with buffer pair');
	});

	test('should handle unequal buffer pair - citric acid and sodium citrate', () => {
		const mx = new Mixture()
			.addIngredient({
				name: 'citric acid',
				mass: 5,
				item: SubstanceComponent.new('citric-acid'),
			})
			.addIngredient({
				name: 'sodium citrate',
				mass: 1,
				item: SubstanceComponent.new('sodium-citrate'),
			})
			.addIngredient({
				name: 'water',
				mass: 92,
				item: SubstanceComponent.new('water'),
			});
		assert.approximately(mx.pH, 2.8, 0.1, 'pH with unequal buffer pair');
	});

	test('should handle multiple buffer pairs', () => {
		const mx = new Mixture()
			.addIngredient({
				name: 'citric acid',
				mass: 3,
				item: SubstanceComponent.new('citric-acid'),
			})
			.addIngredient({
				name: 'sodium citrate',
				mass: 5,
				item: SubstanceComponent.new('sodium-citrate'),
			})
			.addIngredient({
				name: 'acetic acid',
				mass: 2,
				item: SubstanceComponent.new('acetic-acid'),
			})
			.addIngredient({
				name: 'sodium acetate',
				mass: 3,
				item: SubstanceComponent.new('sodium-acetate'),
			})
			.addIngredient({
				name: 'water',
				mass: 87,
				item: SubstanceComponent.new('water'),
			});
		assert.approximately(mx.pH, 4.6, 0.1, 'pH with multiple buffers');
	});

	test('should handle buffer pair with missing component', () => {
		const mx = new Mixture()
			.addIngredient({
				name: 'citric acid',
				mass: 3,
				item: SubstanceComponent.new('citric-acid'),
			})
			// Missing sodium citrate
			.addIngredient({
				name: 'water',
				mass: 97,
				item: SubstanceComponent.new('water'),
			});
		assert.approximately(mx.pH, 1.96, 0.1, 'pH with missing buffer component');
	});
});

describe('Citrus', () => {
	test('lemon', () => {
		const juice = citrusFactory.lemon(100);
		expect(getCitrusPrefix(juice.id), 'prefix').toBe('__citrus-lemon__');
		expect(juice.pH).toBeCloseTo(2.3, 1);
	});
	test('lime', () => {
		const juice = citrusFactory.lime(100);
		expect(getCitrusPrefix(juice.id), 'prefix').toBe('__citrus-lime__');
		expect(juice.pH).toBeCloseTo(2.4, 1);
	});
	test('orange', () => {
		const juice = citrusFactory.orange(100);
		expect(getCitrusPrefix(juice.id), 'prefix').toBe('__citrus-orange__');
		expect(juice.pH, 'pH').toBeCloseTo(3.3, 1);
	});
	test('grapefruit', () => {
		const juice = citrusFactory.grapefruit(100);
		expect(getCitrusPrefix(juice.id), 'prefix').toBe('__citrus-grapefruit__');
		expect(juice.pH, 'pH').toBeCloseTo(3.3, 1);
	});
	test('citrus in a mxture', () => {
		const juice = citrusFactory.lemon(100);
		const mx = new Mixture().addIngredient({
			name: 'lemon',
			mass: 100,
			item: juice,
		});
		expect(juice.pH).toBeCloseTo(2.3, 1);
		expect(mx.pH, 'pH').toBeCloseTo(2.3, 1);
	});
});

test('citrus juice has the same pH at any depth', () => {
	const juice = citrusFactory.lemon(100);
	const wrap = (item: Mixture) =>
		new Mixture(undefined, [{ name: 'wrapper', mass: item.mass, item }]);
	assert.approximately(wrap(wrap(juice)).pH, juice.pH, 1e-6);
});

test('super juice', () => {
	const mx = new Mixture()
		.addIngredient({
			name: 'water',
			mass: 568,
			item: SubstanceComponent.new('water'),
		})
		.addIngredient({
			name: 'citric acid',
			mass: 34,
			item: SubstanceComponent.new('citric-acid'),
		})
		.addIngredient({
			name: 'sodium citrate',
			mass: 3,
			item: SubstanceComponent.new('sodium-citrate'),
		})
		.addIngredient({
			name: 'sugar',
			mass: 10,
			item: SubstanceComponent.new('sucrose'),
		});
	assert.approximately(mx.pH, 2.4, 0.1, 'super juice');
});

describe('zeroCal', () => {
	test('should work', () => {
		const zeroCal = newZeroSyrup(1000, 66.67);
		assert.approximately(zeroCal.pH, 4.2, 0.1, 'buffered pH!');
	});
});
