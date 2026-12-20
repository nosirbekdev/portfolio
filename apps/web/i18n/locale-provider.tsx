'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { DEFAULT_LOCALE, type Locale } from './config';
import { getDictionary } from './dictionaries';

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
	return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

/** Current language and its texts, for client components. */
export function useI18n() {
	const locale = useContext(LocaleContext);
	return { locale, t: getDictionary(locale) };
}
