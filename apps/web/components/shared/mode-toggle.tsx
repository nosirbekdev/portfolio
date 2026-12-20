'use client'

import { useI18n } from '@/i18n/locale-provider'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'
import { Button } from '../ui/button'

function ModeToggle() {
	const [mount, setMount] = useState(false)
	const { setTheme, resolvedTheme } = useTheme()
	const { t } = useI18n()

	useEffect(() => setMount(true), [])

	return mount && resolvedTheme === 'dark' ? (
		<Button
			size={'icon'}
			variant={'ghost'}
			onClick={() => setTheme('light')}
			aria-label={t.nav.toLight}
		>
			<Sun />
		</Button>
	) : (
		<Button
			size={'icon'}
			onClick={() => setTheme('dark')}
			variant={'ghost'}
			aria-label={t.nav.toDark}
		>
			<Moon />
		</Button>
	)
}

export default ModeToggle
