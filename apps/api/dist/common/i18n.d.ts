import { Locale } from '@prisma/client';
export declare const DEFAULT_LOCALE: Locale;
export declare const LOCALES: Locale[];
export declare class LangQuery {
    lang: Locale;
}
export declare function pickTranslation<T extends {
    locale: Locale;
}>(translations: T[], locale: Locale): T | undefined;
export declare function slugify(input: string): string;
