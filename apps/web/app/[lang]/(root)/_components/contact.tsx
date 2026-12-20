import { Mail, MapPin, Phone, type LucideIcon } from 'lucide-react';

interface ContactDetails {
	phone: string | null;
	email: string | null;
	location: string | null;
}

function Row({
	icon: Icon,
	text,
	href,
}: {
	icon: LucideIcon;
	text: string;
	href?: string;
}) {
	const content = (
		<>
			<Icon aria-hidden='true' className='h-5 w-5 flex-none text-anor' />
			<span className='min-w-0 truncate font-medium'>{text}</span>
		</>
	);
	const layout = 'flex min-h-14 items-center gap-4 py-3';

	return (
		<li className='border-t last:border-b'>
			{href ? (
				<a
					href={href}
					className={`${layout} rounded-sm transition-colors hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
				>
					{content}
				</a>
			) : (
				<p className={layout}>{content}</p>
			)}
		</li>
	);
}

// The details come from the profile, so they change from the admin panel.
const ContactPageComponent = ({ phone, email, location }: ContactDetails) => {
	if (!phone && !email && !location) return null;

	return (
		<ul>
			{phone && <Row icon={Phone} text={phone} href={`tel:${phone.replace(/[^+0-9]/g, '')}`} />}
			{email && <Row icon={Mail} text={email} href={`mailto:${email}`} />}
			{location && <Row icon={MapPin} text={location} />}
		</ul>
	);
};

export default ContactPageComponent;
