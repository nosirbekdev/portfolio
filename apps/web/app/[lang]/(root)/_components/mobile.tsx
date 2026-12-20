'use client';

import Logo from '@/components/shared/logo';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { navLinks } from '@/constants';
import { localeHref, stripLocale } from '@/i18n/config';
import { useI18n } from '@/i18n/locale-provider';
import { cn } from '@/lib/utils';
import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

const Mobile = () => {
	const { locale, t } = useI18n();
	const pathname = usePathname();
	const path = stripLocale(pathname);
	const [open, setOpen] = useState(false);

	useEffect(() => {
		setOpen(false);
	}, [pathname]);

	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetTrigger asChild className='flex lg:hidden'>
				<Button size={'icon'} variant={'ghost'} aria-label={t.nav.openMenu}>
					<Menu />
				</Button>
			</SheetTrigger>
			{/* The menu is named by its title and needs no description: say so, or Radix warns. */}
			<SheetContent side={'left'} closeLabel={t.nav.closeMenu} aria-describedby={undefined}>
				<SheetTitle className='sr-only'>{t.nav.menu}</SheetTitle>
				{/* SheetClose shuts the menu on every tap, including the link to the page already open. */}
				<SheetClose asChild>
					<Link href={localeHref(locale, '/')} aria-label={t.nav.home}>
						<Logo />
					</Link>
				</SheetClose>
				<Separator className='my-3' />
				<nav aria-label={t.nav.mainNav}>
					<ul className='flex flex-col space-y-3'>
						{navLinks.map(nav => (
							<li key={nav.route}>
								<SheetClose asChild>
									<Link
										href={localeHref(locale, nav.route)}
										aria-current={path === nav.route ? 'page' : undefined}
										className={cn(
											'hover:bg-accent py-3 px-3 cursor-pointer rounded-sm transition-colors flex items-center gap-2',
											path === nav.route && 'bg-accent text-anor'
										)}
									>
										<nav.icon aria-hidden='true' className='w-5 h-5' />
										{t.nav[nav.key]}
									</Link>
								</SheetClose>
							</li>
						))}
					</ul>
				</nav>
			</SheetContent>
		</Sheet>
	);
};

export default Mobile;
