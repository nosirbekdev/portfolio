import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

/** Full calendar years elapsed since the given year (auto-increments each year). */
export function getYearsSince(startYear: number) {
	return Math.max(0, new Date().getFullYear() - startYear);
}

/**
 * Minutes to read a project's Markdown description, at least one, as two digits. Images
 * are not counted: the description is Markdown rendered without raw HTML.
 */
export function getReadingTime(content: string) {
	const WPS = 250 / 60;
	const words = content.split(/\s+/).filter(word => /\w/.test(word)).length;
	const minutes = Math.max(1, Math.ceil(words / WPS / 60));

	return String(minutes).padStart(2, '0');
}

const UZ_MONTHS = [
	'yanvar',
	'fevral',
	'mart',
	'aprel',
	'may',
	'iyun',
	'iyul',
	'avgust',
	'sentabr',
	'oktabr',
	'noyabr',
	'dekabr',
];

/**
 * A stored date ("2024-06-30" or ISO) in the reader's language. Dates are read in UTC
 * unless a time zone is passed (`timeZone: undefined` means the reader's own).
 *
 * Uzbek is assembled here: most browsers and Node carry no Uzbek month names and would
 * print "2026 M11 22".
 */
export function formatDate(
	value: string,
	locale: string,
	options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' }
) {
	const resolved: Intl.DateTimeFormatOptions = { timeZone: 'UTC', ...options };
	const date = new Date(value);
	if (locale !== 'uz') return new Intl.DateTimeFormat(locale, resolved).format(date);

	// Numbers only, so the result does not depend on any locale data.
	const parts = new Intl.DateTimeFormat('en-GB', {
		timeZone: resolved.timeZone,
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
	}).formatToParts(date);
	const part = (type: string) => parts.find(x => x.type === type)?.value ?? '';

	const name = UZ_MONTHS[Number(part('month')) - 1];
	const month = resolved.month === 'short' ? name.slice(0, 3) : name;
	const day = resolved.day ? `${Number(part('day'))}-${month}` : month;
	const time = resolved.hour ? `, ${part('hour')}:${part('minute')}` : '';
	// A list that asks for no year gets just "23-noyabr".
	const year = resolved.year ? `${part('year')}-yil ` : '';
	return `${year}${day}${time}`;
}

/**
 * Input mask for phone numbers. Uzbek numbers (typed with +998 or 998, or up to nine
 * digits without a plus) come out as "+998 99 679 16 19"; any other international number
 * keeps its plus, digits, spaces, brackets and dashes as typed, so a foreign visitor is
 * not rewritten to +998. An emptied field stays empty.
 */
export function formatUzPhone(value: string): string {
	// Only leading space is dropped: trimming the end would eat each space as it is typed.
	const typed = value.trimStart();
	const hasPlus = typed.startsWith('+');
	let digits = typed.replace(/\D/g, '');
	if (!digits) return hasPlus ? '+' : '';

	const isUzbek = hasPlus ? digits.startsWith('998') : digits.length <= 9 || digits.startsWith('998');
	if (!isUzbek) {
		// What the API accepts: an optional leading plus, then digits, spaces, ( ) and -.
		const rest = typed.slice(hasPlus ? 1 : 0).replace(/[^0-9 ()-]/g, '');
		return `${hasPlus ? '+' : ''}${rest}`.slice(0, 32);
	}

	// "99 8..." is a real operator code, so 998 is the country code only when it was
	// typed with a plus or the number is longer than nine digits.
	if (digits.startsWith('998') && (hasPlus || digits.length > 9)) {
		digits = digits.slice(3);
	}
	digits = digits.slice(0, 9);
	if (!digits) return '+998';

	const groups = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7, 9)];
	return `+998 ${groups.filter(Boolean).join(' ')}`;
}

/**
 * A random UUID v4. crypto.randomUUID exists only in secure contexts (HTTPS, localhost),
 * so plain-HTTP previews build one from getRandomValues instead.
 */
export function randomId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}
	const bytes = new Uint8Array(16);
	if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
		crypto.getRandomValues(bytes);
	} else {
		for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
	}
	bytes[6] = (bytes[6] & 0x0f) | 0x40;
	bytes[8] = (bytes[8] & 0x3f) | 0x80;
	const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Same-origin image paths ("/api/media/…", "/image.png") go through the Next image optimizer. */
export function isLocalImage(src: string): boolean {
	return src.startsWith('/') && !src.startsWith('//');
}
