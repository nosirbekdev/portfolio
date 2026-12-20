import { SITE_URL } from '@/i18n/config';
import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
	return {
		rules: {
			userAgent: '*',
			allow: '/',
			disallow: ['/admin', '/ru/admin', '/en/admin', '/api/admin'],
		},
		sitemap: `${SITE_URL}/sitemap.xml`,
	};
}
