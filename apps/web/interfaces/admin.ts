import type { Tag } from './content';
import type { LinkKind, Locale } from './profile';

// Shapes of the API's /admin responses: full records with every translation.

export type PublishStatus = 'DRAFT' | 'PUBLISHED';
/**
 * Where a contact message stands with the owner's Telegram. SKIPPED: Telegram is not set
 * up on the API, so the message was only stored.
 */
export type DeliveryStatus = 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED';

export interface AdminProfile {
	avatarUrl: string | null;
	email: string | null;
	phone: string | null;
	careerStartYear: number;
	openToWork: boolean;
	skills: string[];
	translations: {
		locale: Locale;
		fullName: string;
		headline: string;
		bio: string;
		location: string;
		resumeUrl: string | null;
		languages: string[];
	}[];
	links: { kind: LinkKind; url: string }[];
	updatedAt: string;
}

export interface AdminCategory {
	id: string;
	slug: string;
	sortOrder: number;
	translations: { locale: Locale; label: string }[];
}

export interface AdminProject {
	id: string;
	slug: string;
	imageUrl: string | null;
	url: string | null;
	githubUrl: string | null;
	status: PublishStatus;
	sortOrder: number;
	publishedAt: string | null;
	categoryId: string | null;
	tags: Tag[];
	translations: { locale: Locale; title: string; summary: string; descriptionMd: string | null }[];
	updatedAt: string;
}

export interface AdminExperience {
	id: string;
	imageUrl: string | null;
	certificateUrl: string | null;
	url: string | null;
	startedAt: string | null;
	endedAt: string | null;
	isCompleted: boolean;
	status: PublishStatus;
	sortOrder: number;
	tags: Tag[];
	translations: { locale: Locale; title: string; summary: string }[];
	updatedAt: string;
}

export interface AdminMessage {
	id: string;
	name: string;
	email: string;
	message: string;
	phone: string | null;
	telegramUser: string | null;
	telegramStatus: DeliveryStatus;
	readAt: string | null;
	createdAt: string;
}
