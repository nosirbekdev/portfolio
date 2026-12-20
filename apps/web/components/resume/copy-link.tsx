'use client';

import { Link2 } from 'lucide-react';
import { toast } from 'sonner';

interface CopyLinkProps {
	label: string;
	copied: string;
	className?: string;
}

/** Copies this page's address, so the card can be passed on in a chat. */
export function CopyLink({ label, copied, className }: CopyLinkProps) {
	const onClick = () => {
		navigator.clipboard.writeText(window.location.href).then(() => toast.success(copied));
	};

	return (
		<button type='button' onClick={onClick} className={className}>
			<Link2 aria-hidden='true' size={16} />
			{label}
		</button>
	);
}
