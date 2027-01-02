const MAIL_FROM = 'Liqueur Solutions <noreply@liqueur-solutions.com>';

export interface Mail {
	to: string;
	subject: string;
	text: string;
}

/** Send a plain-text email through Resend. */
export async function sendMail(apiKey: string, { to, subject, text }: Mail) {
	const response = await fetch('https://api.resend.com/emails', {
		method: 'POST',
		headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, text }),
		signal: AbortSignal.timeout(10_000),
	});
	// Resend's message can quote the address, so leave it out of the error, which gets logged
	if (!response.ok) throw new Error(`Resend answered ${response.status}`);
}
