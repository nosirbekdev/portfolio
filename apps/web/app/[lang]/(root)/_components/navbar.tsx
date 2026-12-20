'use client';

import LanguageSwitch from '@/components/shared/language-switch';
import Logo from '@/components/shared/logo';
import ModeToggle from '@/components/shared/mode-toggle';
import { navLinks } from '@/constants';
import { localeHref, stripLocale } from '@/i18n/config';
import { useI18n } from '@/i18n/locale-provider';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Mobile from './mobile';

function Navbar() {
	const { locale, t } = useI18n();
	const path = stripLocale(usePathname());

	return (
		// Fixed height: every page's top padding (pt-24 and up) is set to clear it.
		<header className='print:hidden h-20 backdrop-blur-sm border-b fixed z-40 inset-x-0 top-0 bg-background/90'>
			<div className='container h-full flex items-center justify-between'>
				{/* Logo */}
				<Link href={localeHref(locale, '/')} aria-label={t.nav.home}>
					<Logo className='w-9 h-9' />
				</Link>

				<div className='flex items-center gap-1'>
					{/* Nav links */}
					<nav className='gap-1 hidden lg:flex'>
						{navLinks.map(nav => (
							<Link
								key={nav.route}
								href={localeHref(locale, nav.route)}
								aria-current={path === nav.route ? 'page' : undefined}
								className={cn(
									'py-1 px-3 rounded-sm text-muted-foreground underline-offset-[10px] decoration-2 decoration-anor transition-colors hover:text-foreground',
									path === nav.route && 'text-foreground underline'
								)}
							>
								{t.nav[nav.key]}
							</Link>
						))}
					</nav>
					<LanguageSwitch className='lg:ml-3' />
					<ModeToggle />
					<Mobile />
				</div>
			</div>
		</header>
	);
}

export default Navbar;
