import type { Dictionary } from '@/i18n/dictionaries';
import { z } from 'zod';

type ContactErrors = Dictionary['contact']['errors'];

// Mirrors the API's contact rules, so the form reports problems before sending.
// Built per language so every message a visitor can see is in their language.
export const contactSchema = (errors: ContactErrors) =>
	z.object({
		message: z.string().trim().min(5, errors.messageShort).max(4000, errors.messageLong),
		email: z.string().trim().email(errors.email).max(254, errors.email),
		name: z.string().trim().min(2, errors.name).max(100, errors.name),
		phone: z
			.string()
			.trim()
			.regex(/^(?:(?=.{7,32}$)\+?[0-9 ()-]+)?$/, errors.phone),
		telegramUser: z
			.string()
			.trim()
			.regex(/^(@?[A-Za-z0-9_]{4,63})?$/, errors.telegram),
		// Hidden field that only bots fill in.
		website: z.string().max(200),
	});

export type ContactValues = z.infer<ReturnType<typeof contactSchema>>;
