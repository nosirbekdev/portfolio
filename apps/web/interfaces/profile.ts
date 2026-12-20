export const LOCALES = ['uz', 'ru', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export type LinkKind =
	| 'GITHUB'
	| 'TELEGRAM'
	| 'LINKEDIN'
	| 'TWITTER'
	| 'EMAIL'
	| 'WEBSITE'
	| 'INSTAGRAM'
	| 'YOUTUBE'
	| 'OTHER';

export interface ProfileCardData {
	locale: Locale;
	availableLocales: Locale[];
	fullName: string;
	headline: string;
	bio: string;
	location: string;
	resumeUrl: string | null;
	/** Spoken languages with their level, e.g. "Ingliz (A2)". */
	languages: string[];
	avatarUrl: string | null;
	email: string | null;
	phone: string | null;
	careerStartYear: number;
	openToWork: boolean;
	skills: string[];
	links: { kind: LinkKind; url: string }[];
	updatedAt: string;
}
