import { applyDecorators } from '@nestjs/common';
import { Locale } from '@prisma/client';
import {
  ArrayMaxSize,
  ArrayMinSize,
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { DEFAULT_LOCALE } from './i18n';

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * Accepts an absolute http(s) URL or a site-relative path ("/resume.pdf").
 * Rejects everything else, including "javascript:" and protocol-relative "//host" values,
 * and any control character (tabs and newlines included): URL parsers strip those, so
 * "/\t/evil.example" would otherwise pass as a path and resolve to another host.
 */
export function IsLinkTarget(options?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isLinkTarget',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: isLinkTarget,
        defaultMessage(args: ValidationArguments) {
          return `${args.property} must be an http(s) URL or a path starting with "/"`;
        },
      },
    });
  };
}

/** The rule behind {@link IsLinkTarget}, for code that checks values outside a DTO. */
export function isLinkTarget(value: unknown): boolean {
  if (typeof value !== 'string' || value.length > 2048) return false;
  if (CONTROL_CHARS.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//') && !value.includes('\\');
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

/** mailto: links are allowed for EMAIL profile links only, so they get their own check. */
export function isMailto(value: string): boolean {
  return /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * A translation set: one entry per locale at most, and the default locale is mandatory
 * because every read falls back to it.
 */
export function IsTranslationSet() {
  return applyDecorators(ArrayMinSize(1), ArrayMaxSize(3), HasDefaultLocaleOnce());
}

function HasDefaultLocaleOnce(options?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'hasDefaultLocaleOnce',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate(value: unknown) {
          if (!Array.isArray(value)) return false;
          const locales = value.map((t: { locale?: Locale }) => t?.locale);
          return locales.includes(DEFAULT_LOCALE) && new Set(locales).size === locales.length;
        },
        defaultMessage(args: ValidationArguments) {
          return `${args.property} must contain "${DEFAULT_LOCALE}" and each locale at most once`;
        },
      },
    });
  };
}
