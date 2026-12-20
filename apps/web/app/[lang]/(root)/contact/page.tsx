import { PageTitle } from '@/components/shared/page-title';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { getProfile } from '@/lib/api';
import { withBuildFallback } from '@/lib/build-fallback';
import { pageMetadata } from '@/lib/seo';
import { Metadata } from 'next';
import ContactPageComponent from '../_components/contact';
import ContactForm from '../_components/form';

interface PageProps {
	params: { lang: Locale };
}

export function generateMetadata({ params }: PageProps): Metadata {
	const t = getDictionary(params.lang);
	return pageMetadata({
		locale: params.lang,
		path: '/contact',
		title: t.meta.contact,
		description: t.meta.contactDescription,
	});
}

const ContactPage = async ({ params }: PageProps) => {
	const t = getDictionary(params.lang);
	// A build without the API still prerenders the form; the address rows just stay out
	// until the first revalidation.
	const profile = await withBuildFallback(getProfile(params.lang), null);

	return (
		<div className='container grid grid-cols-[minmax(0,1fr)] gap-x-16 pb-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]'>
			<div>
				<PageTitle title={t.contact.heading} lead={t.contact.lead} />
				<ContactPageComponent
					phone={profile?.phone ?? null}
					email={profile?.email ?? null}
					location={profile?.location ?? null}
				/>
			</div>
			<div className='max-lg:mt-10 lg:pt-36'>
				<ContactForm />
			</div>
		</div>
	);
};

export default ContactPage;
