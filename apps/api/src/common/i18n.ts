import { ApiPropertyOptional } from '@nestjs/swagger';
import { Locale } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export const DEFAULT_LOCALE: Locale = Locale.uz;
export const LOCALES: Locale[] = [Locale.uz, Locale.ru, Locale.en];

export class LangQuery {
  @ApiPropertyOptional({ enum: Locale, default: DEFAULT_LOCALE })
  @IsOptional()
  @IsEnum(Locale)
  lang: Locale = DEFAULT_LOCALE;
}

/**
 * Requested locale first, then the default locale, then whatever exists.
 * Returns undefined only when there are no translations at all.
 */
export function pickTranslation<T extends { locale: Locale }>(
  translations: T[],
  locale: Locale,
): T | undefined {
  return (
    translations.find((t) => t.locale === locale) ??
    translations.find((t) => t.locale === DEFAULT_LOCALE) ??
    translations[0]
  );
}

// Russian plus the Uzbek Cyrillic letters, lowercase. Shared letters follow the common Russian
// romanisation (х -> kh, ж -> zh); ь and ъ have no sound of their own and are dropped.
const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};

// Symbols that tell technologies apart ("C", "C++", "C#"), spelled out as words.
const SYMBOLS: Record<string, string> = { '+': 'plus', '#': 'sharp' };

/**
 * Lowercase latin letters and digits joined by single dashes. Cyrillic is transliterated and
 * "+" / "#" become words, so "C++" is c-plus-plus and "C#" is c-sharp rather than both "c".
 * Anything else (dots, spaces, other scripts) separates words: "Next.js" is next-js.
 * Returns an empty string when nothing usable is left.
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[\u0400-\u04ff]/g, (c) => CYRILLIC[c] ?? '-')
    .replace(/[+#]/g, (c) => `-${SYMBOLS[c]}-`)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
