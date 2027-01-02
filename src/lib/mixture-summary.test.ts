import { expect, it } from 'vitest';
import { newSpirit } from './mixture-factories.js';
import { describeDay, summarize } from './mixture-summary.js';
import { Mixture } from './mixture.js';
import { SubstanceComponent } from './ingredients/substance-component.js';

it('summarizes a liqueur as its ABV and sweetness', () => {
	expect(summarize('53.3 proof 10.6 ºBx liqueur')).toBe('27% ABV, 11% sweet');
	const mixture = new Mixture();
	const spirit = newSpirit(500, 40);
	mixture.addIngredient({ name: '', mass: spirit.mass, item: spirit });
	mixture.addIngredient({ name: '', mass: 80, item: SubstanceComponent.new('sucrose') });
	expect(summarize(mixture.describe())).toMatch(/^\d+% ABV, \d+% sweet$/);
});

it('leaves other descriptions as they are', () => {
	expect(summarize('1:1 Sucrose syrup')).toBe('1:1 Sucrose syrup');
});

it.each([
	[new Date(2027, 0, 2, 0, 5), 'today'],
	[new Date(2027, 0, 1, 23, 55), 'yesterday'],
	[new Date(2026, 11, 28), 'Dec 28, 2026'],
])('describes the day of %s', (then, day) => {
	expect(describeDay(then.toISOString(), new Date(2027, 0, 2, 9), 'en-US')).toBe(day);
});

it('leaves out this year', () => {
	const now = new Date(2027, 5, 2);
	expect(describeDay(new Date(2027, 2, 9).toISOString(), now, 'en-US')).toBe('Mar 9');
});
