import type { LinkKind } from '@/interfaces/profile';
import {
	Github,
	Globe,
	Instagram,
	Link as LinkIcon,
	Linkedin,
	Mail,
	Send,
	Twitter,
	Youtube,
	type LucideIcon,
} from 'lucide-react';

export const linkIcons: Record<LinkKind, LucideIcon> = {
	GITHUB: Github,
	TELEGRAM: Send,
	LINKEDIN: Linkedin,
	TWITTER: Twitter,
	EMAIL: Mail,
	WEBSITE: Globe,
	INSTAGRAM: Instagram,
	YOUTUBE: Youtube,
	OTHER: LinkIcon,
};
