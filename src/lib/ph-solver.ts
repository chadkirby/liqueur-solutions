import { getCitrusMineralRatio } from './ingredients/citrus-ids.js';
import {
	getAcidBaseProfile,
	getAcidBaseRole,
	interpolator,
	type InterplTable,
} from './ingredients/substances.js';
import type { DecoratedSubstance } from './mixture-types.js';

/**
 * Shift in the pKa of acetic acid caused by ethanol, relative to pure
 * water, at 25 °C. The first column is the weight fraction of ethanol in
 * the ethanol + water solvent.
 *
 * Measured by the US National Bureau of Standards:
 * https://pmc.ncbi.nlm.nih.gov/articles/PMC5287090 (Table 1).
 *
 * We don't have equivalent data for the other acids, so we assume that
 * they all shift by the same amount.
 */
const ethanolPkaShift: InterplTable = [
	[0, 0],
	[0.0764, 0.112],
	[0.1543, 0.248],
	[0.2328, 0.401],
	[0.3158, 0.582],
	[0.4013, 0.769],
	[0.4918, 1.017],
	[0.5876, 1.258],
	[0.6899, 1.597],
	[0.8343, 2.535],
];
const maxEthanolFraction = 0.8343;

/**
 * Estimate the pH of a mixture.
 *
 * All of the acids and salts share one solution, and so one pH: we add up
 * everything that carries a charge, and find the pH where the positive and
 * negative charges balance.
 *
 * Not modeled: CO₂ escaping from bicarbonates as they react with acid,
 * the limited solubility of some salts, and the effect of sugar.
 */
export function getMixturePh(mxVolume: number, substances: DecoratedSubstance[]): number {
	if (!(mxVolume > 0)) return 7;

	const liters = mxVolume / 1000;
	const weakAcids: WeakAcid[] = [];
	let cationMolarity = 0;
	let inertIonicStrength = 0;
	let ethanolMass = 0;
	let waterMass = 0;

	for (const { substanceId, mixtureId, item, mass } of substances) {
		if (substanceId === 'ethanol') ethanolMass += mass;
		if (substanceId === 'water') waterMass += mass;

		const profile = getAcidBaseProfile(substanceId);
		if (!profile) continue;

		const molarity = item.getMoles(mass) / liters;
		inertIonicStrength += molarity * profile.inertIonicStrength;
		if (profile.pKa.length) {
			weakAcids.push({ molarity, pKa: profile.pKa });
			cationMolarity += molarity * profile.cations;
		}
		if (substanceId === 'citric-acid') {
			// the minerals in citrus juice neutralize some of its acid
			cationMolarity += molarity * getCitrusMineralRatio(mixtureId);
		}
	}

	if (!weakAcids.length) return 7;

	const ethanolFraction = ethanolMass > 0 ? ethanolMass / (ethanolMass + waterMass) : 0;
	const pKaShift = interpolator(
		ethanolPkaShift,
		// the interpolator can't look up the very end of the table
		Math.min(ethanolFraction, maxEthanolFraction - 1e-9),
	);

	return calculatePh({ weakAcids, cationMolarity, inertIonicStrength, pKaShift });
}

/** Total concentration (mol/L) of the acids in a mixture, including their salts. */
export function getAcidBaseMolarity(mxVolume: number, substances: DecoratedSubstance[]): number {
	if (!(mxVolume > 0)) return 0;
	const moles = substances
		.filter(({ substanceId }) => getAcidBaseRole(substanceId))
		.reduce((acc, { item, mass }) => acc + item.getMoles(mass), 0);
	return moles / (mxVolume / 1000);
}

export type WeakAcid = {
	/** total concentration (mol/L) of the acid in all of its forms, including its salts */
	molarity: number;
	/** pKa of each dissociation step of the fully-protonated acid */
	pKa: readonly number[];
};

export type PhInput = {
	weakAcids: WeakAcid[];
	/** concentration (mol/L) of the sodium or potassium that came with the salts of the acids */
	cationMolarity?: number;
	/** ionic strength (mol/L) due to salts, like NaCl, that are neither acids nor bases */
	inertIonicStrength?: number;
	/** amount to add to every pKa */
	pKaShift?: number;
};

/**
 * Calculate the pH of a solution of any number of weak acids and their
 * salts.
 *
 * For each weak acid HₙA, the concentration of each of its forms is fixed
 * by the pH and the acid's pKa values. At equilibrium the charges balance:
 *
 *   [Na⁺] + [H⁺] = [OH⁻] + Σ ([Hₙ₋₁A⁻] + 2[Hₙ₋₂A²⁻] + ...)
 *
 * The left side falls and the right side rises with pH, so there is
 * exactly one solution.
 *
 * Ions shield each other, which makes acids stronger than their pKa
 * suggests. That depends on the ionic strength, which in turn depends on
 * the pH, so we alternate between the two until they agree.
 *
 * @example calculatePh({ weakAcids: [{ molarity: 0.1, pKa: [4.76] }] }); // 2.88
 */
export function calculatePh({
	weakAcids,
	cationMolarity = 0,
	inertIonicStrength = 0,
	pKaShift = 0,
}: PhInput): number {
	function getCharges(pH: number, ionicStrength: number) {
		const logGamma1 = logActivityCoefficient(1, ionicStrength);
		// pH measures the activity of H⁺, not its concentration
		const H = 10 ** (-pH - logGamma1);
		const OH = 10 ** (pH - 14 - logGamma1);

		let netCharge = cationMolarity + H - OH;
		let sumOfSquares = cationMolarity + H + OH;

		for (const { molarity, pKa } of weakAcids) {
			// amount of each form, relative to the undissociated acid
			let logAmount = 0;
			let total = 1;
			let charge = 0;
			let chargeSquared = 0;
			pKa.forEach((pK, i) => {
				const z = i + 1;
				logAmount += pH - (pK + pKaShift);
				const amount = 10 ** (logAmount - logActivityCoefficient(z, ionicStrength));
				total += amount;
				charge += z * amount;
				chargeSquared += z * z * amount;
			});
			netCharge -= (molarity * charge) / total;
			sumOfSquares += (molarity * chargeSquared) / total;
		}
		return { netCharge, ionicStrength: inertIonicStrength + sumOfSquares / 2 };
	}

	let ionicStrength = inertIonicStrength;
	let pH = 7;
	for (let i = 0; i < 20; i++) {
		pH = bisect((x) => getCharges(x, ionicStrength).netCharge, 0, 14);
		const next = getCharges(pH, ionicStrength).ionicStrength;
		if (Math.abs(next - ionicStrength) < 1e-5) break;
		ionicStrength = next;
	}
	return pH;
}

/**
 * Log₁₀ of the activity coefficient of an ion, from the Davies equation.
 *
 * The equation is only good up to an ionic strength of about 0.5 mol/L, so
 * we use its value there for anything more concentrated.
 *
 * @param z - charge of the ion
 * @param ionicStrength - ionic strength of the solution in mol/L
 */
function logActivityCoefficient(z: number, ionicStrength: number): number {
	const I = Math.min(ionicStrength, 0.5);
	const sqrtI = Math.sqrt(I);
	return -0.509 * z * z * (sqrtI / (1 + sqrtI) - 0.3 * I);
}

/** Find where a decreasing function crosses zero. */
function bisect(fn: (x: number) => number, low: number, high: number): number {
	while (high - low > 1e-9) {
		const mid = (low + high) / 2;
		if (fn(mid) > 0) low = mid;
		else high = mid;
	}
	return (low + high) / 2;
}
