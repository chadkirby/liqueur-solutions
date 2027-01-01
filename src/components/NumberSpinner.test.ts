import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import NumberSpinner from './NumberSpinner.svelte';

function renderSpinner(set: (n: number) => number) {
	render(NumberSpinner, {
		value: 40,
		set,
		increment: () => 41,
		decrement: () => 39,
		format: (n: number) => n.toFixed(1),
		minMax: { min: 0, max: 100 },
	});
	return screen.getByRole<HTMLInputElement>('textbox');
}

it.each(['{Enter}', '{Tab}'])(
	'goes back to the real value if it cannot be set (%s)',
	async (key) => {
		const input = renderSpinner(() => {
			throw new Error('impossible');
		});
		const user = userEvent.setup();
		await user.clear(input);
		await user.type(input, `97${key}`);
		expect(input).toHaveValue('40.0');
	},
);

it('shows the new value if it can be set', async () => {
	const input = renderSpinner((n) => n);
	const user = userEvent.setup();
	await user.clear(input);
	await user.type(input, '50{Enter}');
	expect(input).toHaveValue('50.0');
});
