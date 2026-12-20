import { cn } from '@/lib/utils';
import { AvatarPhoto } from './avatar-photo';

/** "Nosirbek Ismoilov" gives "NI". */
export function initials(fullName: string): string {
	return fullName
		.split(/\s+/)
		.slice(0, 2)
		.map(word => word.charAt(0).toUpperCase())
		.join('');
}

/**
 * A person's photo over their monogram. The monogram is woven into the frame and the photo,
 * when it arrives, covers it: a slow or missing image never leaves an empty box, on screen
 * or on paper.
 *
 * `size` is the widest the photo is drawn, in CSS pixels. It is given as the image's width
 * (not `fill` with `sizes`), so the optimizer offers just that width and its double instead
 * of every width up to 3840.
 */
export function Avatar({
	name,
	src,
	size,
	className,
	monogramClassName,
}: {
	name: string;
	src?: string | null;
	size: number;
	/** The frame: its size, corners and border. */
	className?: string;
	/** The letters' size. */
	monogramClassName?: string;
}) {
	return (
		<div
			className={cn(
				'relative grid place-items-center overflow-hidden bg-[var(--thread-ground)] [print-color-adjust:exact]',
				className
			)}
		>
			<span
				aria-hidden='true'
				className={cn(
					'font-display font-semibold tracking-[-0.04em] text-[var(--thread-silk)]',
					monogramClassName
				)}
			>
				{initials(name)}
			</span>
			{src && <AvatarPhoto key={src} src={src} size={size} />}
		</div>
	);
}
