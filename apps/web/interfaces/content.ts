import type { Locale } from './profile';

export interface Tag {
	slug: string;
	name: string;
}

export interface Project {
	slug: string;
	locale: Locale;
	title: string;
	summary: string;
	/** Markdown; only present on the single-project response. */
	descriptionMd?: string | null;
	imageUrl: string | null;
	url: string | null;
	githubUrl: string | null;
	category: { slug: string; label: string } | null;
	tags: Tag[];
	publishedAt: string | null;
}

export interface Experience {
	id: string;
	locale: Locale;
	title: string;
	summary: string;
	imageUrl: string | null;
	certificateUrl: string | null;
	url: string | null;
	startedAt: string | null;
	endedAt: string | null;
	isCompleted: boolean;
	tags: Tag[];
}
