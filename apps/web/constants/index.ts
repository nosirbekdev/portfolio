import { Contact2, FileCode2, FileText, Home, ListCollapse } from 'lucide-react';

// `key` is the link's text in i18n/dictionaries (nav.*).
export const navLinks = [
	{ key: 'home', route: '/', icon: Home },
	{ key: 'about', route: '/about', icon: ListCollapse },
	{ key: 'projects', route: '/projects', icon: FileCode2 },
	{ key: 'resume', route: '/resume', icon: FileText },
	{ key: 'contact', route: '/contact', icon: Contact2 },
] as const;

// Year Nosirbek started as a developer — used to auto-calculate years of experience.
export const CAREER_START_YEAR = 2023;
