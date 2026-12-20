import { UnprocessableEntityException } from '@nestjs/common';
import { Locale } from '@prisma/client';
import { pickTranslation, slugify } from './i18n';
import { connectTags } from './tags';

const t = (locale: Locale) => ({ locale, title: locale });

describe('pickTranslation', () => {
  it('returns the requested locale when it exists', () => {
    expect(pickTranslation([t('uz'), t('ru'), t('en')], 'ru')?.title).toBe('ru');
  });

  it('falls back to uz when the requested locale is missing', () => {
    expect(pickTranslation([t('en'), t('uz')], 'ru')?.title).toBe('uz');
  });

  it('falls back to any translation when uz is missing too', () => {
    expect(pickTranslation([t('en')], 'ru')?.title).toBe('en');
  });

  it('returns undefined when there are no translations', () => {
    expect(pickTranslation([], 'uz')).toBeUndefined();
  });
});

describe('slugify', () => {
  it('lowercases and joins words with single dashes', () => {
    expect(slugify('  Next.js  App Router ')).toBe('next-js-app-router');
  });

  it('keeps the slugs existing tags were stored under', () => {
    expect(slugify('Node.js')).toBe('node-js');
    expect(slugify('Next.js')).toBe('next-js');
    expect(slugify('Tailwind CSS')).toBe('tailwind-css');
    expect(slugify('.NET')).toBe('net');
  });

  it('spells out + and # so C, C++ and C# stay apart', () => {
    expect(slugify('C')).toBe('c');
    expect(slugify('C++')).toBe('c-plus-plus');
    expect(slugify('C#')).toBe('c-sharp');
    expect(slugify('F#')).toBe('f-sharp');
    expect(slugify('Notepad++ ')).toBe('notepad-plus-plus');
  });

  it('transliterates Russian Cyrillic', () => {
    expect(slugify('Фронтенд')).toBe('frontend');
    expect(slugify('Искусственный интеллект')).toBe('iskusstvennyy-intellekt');
    expect(slugify('Объектно-ориентированное программирование')).toBe(
      'obektno-orientirovannoe-programmirovanie',
    );
    expect(slugify('Щука, Ёж и Хабаровск')).toBe('shchuka-yozh-i-khabarovsk');
  });

  it('transliterates the Uzbek Cyrillic letters', () => {
    expect(slugify('Ўзбекистон')).toBe('ozbekiston');
    expect(slugify('Қашқадарё')).toBe('qashqadaryo');
    expect(slugify('Ғалаба')).toBe('galaba');
    expect(slugify('Ҳунар')).toBe('hunar');
  });

  it('returns an empty string when nothing usable is left', () => {
    expect(slugify('日本語')).toBe('');
    expect(slugify(' -- ')).toBe('');
  });
});

describe('connectTags', () => {
  it('treats names with the same slug as one tag', () => {
    expect(connectTags(['NestJS', 'nestjs', 'React'])).toEqual([
      { where: { slug: 'nestjs' }, create: { slug: 'nestjs', name: 'NestJS' } },
      { where: { slug: 'react' }, create: { slug: 'react', name: 'React' } },
    ]);
  });

  it('rejects a name that cannot become a slug', () => {
    expect(() => connectTags(['日本語'])).toThrow(UnprocessableEntityException);
  });

  it('accepts Cyrillic names and keeps C, C++ and C# apart', () => {
    expect(connectTags(['Фронтенд', 'C', 'C++', 'C#']).map((t) => t.where.slug)).toEqual([
      'frontend',
      'c',
      'c-plus-plus',
      'c-sharp',
    ]);
  });

  it('refuses two different names that would share a slug', () => {
    expect(() => connectTags(['Next.js', 'Next JS'])).toThrow(UnprocessableEntityException);
    expect(() => connectTags(['Next.js', 'Next JS'])).toThrow(/"Next\.js" and "Next JS"/);
  });
});
