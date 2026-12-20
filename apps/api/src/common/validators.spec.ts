import 'reflect-metadata';
import { validateSync } from 'class-validator';
import { IsLinkTarget, isLinkTarget, isMailto } from './validators';

class Link {
  @IsLinkTarget()
  url!: unknown;
}

const valid = (url: unknown) => {
  const link = new Link();
  link.url = url;
  return validateSync(link).length === 0;
};

describe('isLinkTarget', () => {
  it('applies the decorator rule to plain values', () => {
    expect(isLinkTarget('https://example.com/a.png')).toBe(true);
    expect(isLinkTarget('/resume.pdf')).toBe(true);
    expect(isLinkTarget('javascript:alert(1)')).toBe(false);
    expect(isLinkTarget('//evil.example')).toBe(false);
    expect(isLinkTarget('ftp://example.com/x')).toBe(false);
    expect(isLinkTarget(null)).toBe(false);
  });
});

describe('IsLinkTarget', () => {
  it.each([
    'https://example.com',
    'http://example.com/path?q=1#x',
    '/resume.pdf',
    '/api/media/abc123',
  ])('accepts %p', (url) => {
    expect(valid(url)).toBe(true);
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,hi',
    '//evil.example',
    '/\\evil.example',
    'ftp://example.com',
    'example.com',
    '',
    `https://example.com/${'a'.repeat(2048)}`,
    42,
    null,
  ])('rejects %p', (url) => {
    expect(valid(url)).toBe(false);
  });

  it.each([
    ['tab', '/\t/evil.example'],
    ['newline', '/\n/evil.example'],
    ['carriage return', 'https://example.com/\r\nSet-Cookie:x'],
    ['NUL', '/resume.pdf\u0000'],
    ['unit separator', 'https://exa\u001fmple.com'],
    ['DEL', '/a\u007fb'],
    ['leading tab', '\thttps://example.com'],
  ])('rejects a %s anywhere', (_name, url) => {
    expect(valid(url)).toBe(false);
  });
});

describe('isMailto', () => {
  it('accepts a plain address and rejects anything else', () => {
    expect(isMailto('mailto:me@example.com')).toBe(true);
    expect(isMailto('mailto:not an address')).toBe(false);
    expect(isMailto('https://example.com')).toBe(false);
  });
});
