import { LOCALES, type Locale } from '@/i18n/config';
import type { AdminDictionary } from '@/i18n/admin';
import { getDictionary } from '@/i18n/dictionaries';
import { AdminError } from './api';

/** Text fields of one record, per language: texts.ru.title */
export type Texts<F extends string> = Record<Locale, Record<F, string>>;

export function emptyTexts<F extends string>(fields: readonly F[]): Texts<F> {
	const blank = () => Object.fromEntries(fields.map(f => [f, ''])) as Record<F, string>;
	return { uz: blank(), ru: blank(), en: blank() };
}

/** The API's translation list as form state. */
export function toTexts<F extends string>(
	fields: readonly F[],
	translations: ({ locale: Locale } & Partial<Record<F, string | null>>)[]
): Texts<F> {
	const texts = emptyTexts(fields);
	for (const translation of translations) {
		for (const field of fields) texts[translation.locale][field] = translation[field] ?? '';
	}
	return texts;
}

export function hasText<F extends string>(texts: Texts<F>, locale: Locale): boolean {
	return Object.values<string>(texts[locale]).some(value => value.trim() !== '');
}

export function filledLocales<F extends string>(texts: Texts<F>): Record<Locale, boolean> {
	return { uz: hasText(texts, 'uz'), ru: hasText(texts, 'ru'), en: hasText(texts, 'en') };
}

/**
 * Form state back to the API's list. A language left completely empty is not sent, so
 * the site falls back to Uzbek for it; `optional` fields are sent only when filled.
 */
export function fromTexts<F extends string>(texts: Texts<F>, optional: readonly F[] = []) {
	return LOCALES.filter(locale => hasText(texts, locale)).map(locale => {
		const entry: Record<string, string> = { locale };
		for (const [field, value] of Object.entries<string>(texts[locale])) {
			const trimmed = value.trim();
			if (trimmed || !optional.includes(field as F)) entry[field] = trimmed;
		}
		return entry;
	});
}

/**
 * Names the required texts that are missing: all of them in Uzbek, and in any other
 * language that has been started. `labels` gives each required field its on-screen name.
 */
export function missingTexts<F extends string>(
	texts: Texts<F>,
	labels: Partial<Record<F, string>>
): string[] {
	const missing: string[] = [];
	for (const locale of LOCALES) {
		if (locale !== LOCALES[0] && !hasText(texts, locale)) continue;
		for (const [field, label] of Object.entries<string | undefined>(labels)) {
			if (label && !texts[locale][field as F].trim()) {
				missing.push(`${getDictionary(locale).language.name}: ${label}`);
			}
		}
	}
	return missing;
}

export const optionalText = (value: string) => value.trim() || undefined;

/** What went wrong with a value, keyed by its field: "url", or "title.ru" for a translation. */
export type FieldErrors = Record<string, string>;

export interface SaveProblem {
	/** Lines for the list above the form. */
	items: string[];
	/** Messages to show under the fields themselves. */
	fields: FieldErrors;
}

/**
 * One API validation message ("imageUrl must be a URL address", "translations.1.title must
 * be shorter than or equal to 160 characters") in the owner's language. Null when the
 * message is not one we know, so the caller can show it as it came.
 */
function localizeRule(rule: string, a: AdminDictionary): string | null {
	let match: RegExpMatchArray | null;
	if (/must be (a URL address|an http\(s\) URL)/.test(rule)) return a.errors.url;
	if (/must be an email/.test(rule)) return a.errors.email;
	if ((match = rule.match(/shorter than or equal to (\d+)/))) return a.errors.tooLong(Number(match[1]));
	if (/should not be empty|longer than or equal to|must be a string/.test(rule)) return a.errors.required;
	if ((match = rule.match(/must not be less than (\d+)/))) return a.errors.min(Number(match[1]));
	if ((match = rule.match(/must not be greater than (\d+)/))) return a.errors.max(Number(match[1]));
	if (/is not a real date/.test(rule)) return a.errors.date;
	if (/must match/.test(rule)) return a.errors.format;
	if (/must be (an integer|a number|a boolean|an array|one of)/.test(rule)) return a.errors.invalid;
	return null;
}

// Messages the API words by hand, with the field they belong to.
const KNOWN_DETAILS: { pattern: RegExp; field: string; text: (a: AdminDictionary) => string }[] = [
	{ pattern: /^endedAt must not be before startedAt/, field: 'endedAt', text: a => a.experiences.endBeforeStart },
	{ pattern: /^endedAt needs a startedAt/, field: 'startedAt', text: a => a.experiences.startNeeded },
	{ pattern: /^An entry with an end date is completed/, field: 'isCompleted', text: a => a.experiences.isCompletedHint },
];

/**
 * The lines to show for a failed save, in the owner's language. `body` is what was sent:
 * it tells which language a translation error ("translations.1.title ...") belongs to.
 * Messages we do not recognise are shown as the API wrote them.
 */
export function saveErrors(
	err: unknown,
	a: AdminDictionary,
	{ conflict = a.common.conflict, body }: { conflict?: string; body?: unknown } = {}
): SaveProblem {
	const problem: SaveProblem = { items: [], fields: {} };
	if (!(err instanceof AdminError)) {
		problem.items.push(a.errors.unreachable);
		return problem;
	}
	if (err.status === 401) {
		problem.items.push(a.errors.sessionExpired);
		return problem;
	}
	if (err.status === 413 || err.code === 'PAYLOAD_TOO_LARGE') {
		problem.items.push(a.errors.tooLarge);
		return problem;
	}
	if (err.status === 409) {
		if (err.detail === 'Referenced record does not exist') {
			problem.fields.categoryId = a.errors.missingReference;
			problem.items.push(a.errors.missingReference);
		} else {
			problem.fields.slug = conflict;
			problem.items.push(conflict);
		}
		return problem;
	}
	if (err.status === 0 || err.status >= 500) {
		problem.items.push(a.errors.unreachable);
		return problem;
	}

	const translations = (body as { translations?: { locale?: Locale }[] } | undefined)?.translations;
	const rules = err.errors.length > 0 ? err.errors : err.detail ? [err.detail] : [];
	let marked = false;

	for (const rule of rules) {
		const known = KNOWN_DETAILS.find(entry => entry.pattern.test(rule));
		if (known) {
			problem.fields[known.field] = known.text(a);
			problem.items.push(known.text(a));
			continue;
		}

		const text = localizeRule(rule, a);
		const path = rule.match(/^([A-Za-z]+(?:\.\d+(?:\.[A-Za-z]+)?)?) /)?.[1];
		if (!text || !path) {
			problem.items.push(rule);
			continue;
		}

		// "translations.1.title": the field sits in a language tab, which may be closed, so
		// the list names the language too.
		const translation = path.match(/^translations\.(\d+)\.(\w+)$/);
		const locale = translation ? translations?.[Number(translation[1])]?.locale : undefined;
		if (translation && locale) {
			const key = `${translation[2]}.${locale}`;
			problem.fields[key] ??= text;
			problem.items.push(`${getDictionary(locale).language.name}: ${text}`);
			continue;
		}

		problem.fields[path] ??= text;
		marked = true;
	}

	if (marked) problem.items.unshift(a.errors.checkFields);
	return problem;
}

/**
 * The address name for a title: "Onlayn kitob doʻkoni" gives "onlayn-kitob-dokoni".
 * Apostrophe-like marks in Uzbek letters are dropped rather than turned into dashes.
 */
export function slugFromTitle(title: string): string {
	return title
		.toLowerCase()
		.replace(/[ʻʼ‘’'`]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.slice(0, 80)
		.replace(/^-+|-+$/g, '');
}
