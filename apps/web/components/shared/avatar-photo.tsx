'use client';

import { isLocalImage } from '@/lib/utils';
import Image from 'next/image';
import { useState } from 'react';

/**
 * The photo half of Avatar. A photo that fails to load is taken away, so the monogram
 * under it shows clean instead of behind the browser's broken-image mark.
 */
export function AvatarPhoto({ src, size }: { src: string; size: number }) {
	const [failed, setFailed] = useState(false);
	if (failed) return null;
	return (
		// Uploads go through the optimizer; an address typed in the admin panel loads as is.
		<Image
			src={src}
			alt=''
			width={size}
			height={size}
			unoptimized={!isLocalImage(src)}
			onError={() => setFailed(true)}
			className='absolute inset-0 h-full w-full object-cover'
		/>
	);
}
