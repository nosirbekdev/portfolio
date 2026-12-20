'use client';

import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/locale-provider';
import Telegram from '@/components/shared/icons/telegram';
import { Facebook, Link2, Linkedin, Twitter } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

/** Sends this page to a network's share dialog, or copies its address. */
function ShareBtns() {
	const { t } = useI18n();
	// The address is only known in the browser; until then the links have nowhere to go.
	const [url, setUrl] = useState('');

	useEffect(() => {
		setUrl(window.location.href);
	}, []);

	const target = encodeURIComponent(url);
	const networks = [
		{ name: 'Telegram', icon: Telegram, href: `https://t.me/share/url?url=${target}` },
		{ name: 'X (Twitter)', icon: Twitter, href: `https://x.com/intent/post?url=${target}` },
		{
			name: 'LinkedIn',
			icon: Linkedin,
			href: `https://www.linkedin.com/sharing/share-offsite/?url=${target}`,
		},
		{
			name: 'Facebook',
			icon: Facebook,
			href: `https://www.facebook.com/sharer/sharer.php?u=${target}`,
		},
	];

	const onCopy = () => {
		navigator.clipboard.writeText(url).then(() => toast.success(t.projects.linkCopied));
	};

	return (
		<div className='mt-3 flex flex-wrap gap-2'>
			{networks.map(network => (
				<Button key={network.name} asChild size='icon' variant='outline' aria-label={network.name}>
					<a href={url ? network.href : undefined} target='_blank' rel='noopener noreferrer'>
						<network.icon />
					</a>
				</Button>
			))}
			<Button size='icon' variant='outline' onClick={onCopy} aria-label={t.projects.copyLink}>
				<Link2 />
			</Button>
		</div>
	);
}

export default ShareBtns;
