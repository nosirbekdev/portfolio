'use client';

import type { ProfileCardData } from '@/interfaces/profile';
import { Download } from 'lucide-react';

// vCard text values escape backslash, comma, semicolon and line breaks.
const escape = (value: string) =>
	value.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');

function toVCard(card: ProfileCardData): string {
	const [first = '', ...rest] = card.fullName.split(/\s+/);
	const lines = [
		'BEGIN:VCARD',
		'VERSION:3.0',
		`FN:${escape(card.fullName)}`,
		`N:${escape(rest.join(' '))};${escape(first)};;;`,
		`TITLE:${escape(card.headline)}`,
		card.phone ? `TEL;TYPE=CELL:${escape(card.phone)}` : null,
		card.email ? `EMAIL;TYPE=INTERNET:${escape(card.email)}` : null,
		...card.links
			.filter(link => link.kind !== 'EMAIL')
			// URL is a URI value, not text: it is written as is, only line breaks removed.
			.map(link => `URL:${link.url.replace(/[\r\n]/g, '')}`),
		`NOTE:${escape(card.bio)}`,
		'END:VCARD',
	];
	return lines.filter(line => line !== null).join('\r\n');
}

interface SaveContactProps {
	card: ProfileCardData;
	label: string;
	className?: string;
}

/** Downloads the card as a .vcf file, which phones and mail apps add to contacts. */
export function SaveContact({ card, label, className }: SaveContactProps) {
	const onClick = () => {
		const url = URL.createObjectURL(new Blob([toVCard(card)], { type: 'text/vcard;charset=utf-8' }));
		const link = document.createElement('a');
		link.href = url;
		link.download = `${card.fullName.replace(/\s+/g, '-')}.vcf`;
		link.click();
		// Revoking in the same tick can cancel the download in some browsers.
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};

	return (
		<button type='button' onClick={onClick} className={className}>
			<Download aria-hidden='true' size={16} />
			{label}
		</button>
	);
}
