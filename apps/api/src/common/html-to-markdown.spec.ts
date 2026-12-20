import { htmlToMarkdown, paragraphTexts } from './html-to-markdown';

describe('paragraphTexts', () => {
  it('returns the decoded text of each paragraph and skips empty ones', () => {
    expect(paragraphTexts('<p>HTML &amp; CSS</p><p> </p><p>Formik </p>')).toEqual([
      'HTML & CSS',
      'Formik',
    ]);
  });
});

describe('htmlToMarkdown', () => {
  it('keeps bold text and line breaks inside a paragraph', () => {
    expect(htmlToMarkdown('<p><strong>Kirish:</strong><br>Ro&#39;yxatdan o&#39;tish.</p>')).toBe(
      "**Kirish:**  \nRo'yxatdan o'tish.",
    );
  });

  it('separates paragraphs with a blank line', () => {
    expect(htmlToMarkdown('<p>Bir</p><p>Ikki</p>')).toBe('Bir\n\nIkki');
  });

  it('converts bullet and numbered lists', () => {
    expect(htmlToMarkdown('<ul><li><div>A</div></li><li><div>B</div></li></ul>')).toBe('- A\n\n- B');
    expect(htmlToMarkdown('<ol><li>A</li><li>B</li></ol>')).toBe('1. A\n2. B');
  });

  it('converts headings and inline code', () => {
    expect(htmlToMarkdown('<h3>Stack</h3><p>Uses <code>npm</code></p>')).toBe(
      '### Stack\n\nUses `npm`',
    );
  });

  it('drops unknown tags but keeps their text', () => {
    expect(htmlToMarkdown('<p>Hi <script>alert(1)</script><span onclick="x()">there</span></p>')).toBe(
      'Hi alert(1)there',
    );
  });

  it('keeps only http(s) links', () => {
    expect(htmlToMarkdown('<a href="https://a.uz">sayt</a> <a href="javascript:x()">yomon</a>')).toBe(
      '[sayt](https://a.uz) yomon',
    );
  });
});

describe('htmlToMarkdown safety and structure', () => {
  it('keeps encoded tags as visible text instead of turning them into HTML', () => {
    const md = htmlToMarkdown('<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp;lt;b&amp;gt;</p>');
    expect(md).toBe('\\<script>alert(1)\\</script> &lt;b&gt;');
    expect(md).not.toMatch(/(^|[^\\])<[a-z/]/i);
  });

  it('escapes a stray "<" and a backslash that would cancel the escape', () => {
    expect(htmlToMarkdown('<p>a < b, x\\&lt;img&gt;</p>')).toBe('a \\< b, x\\\\\\<img>');
  });

  it('leaves "<" inside inline code as it is', () => {
    expect(htmlToMarkdown('<p>Use <code>a &lt; b</code></p>')).toBe('Use `a < b`');
  });

  it('keeps ordered numbering after a nested list', () => {
    expect(
      htmlToMarkdown('<ol><li>A<ul><li>x</li><li>y</li></ul></li><li>B</li><li>C</li></ol>'),
    ).toBe('1. A\n   - x\n   - y\n2. B\n3. C');
  });

  it('numbers a nested ordered list on its own', () => {
    expect(htmlToMarkdown('<ul><li>A<ol><li>x</li><li>y</li></ol></li><li>B</li></ul>')).toBe(
      '- A\n  1. x\n  2. y\n- B',
    );
  });

  it('skips empty emphasis instead of printing stray markers', () => {
    expect(htmlToMarkdown('<p>a<strong> </strong>b <em></em>c <b>ok</b></p>')).toBe('a b c **ok**');
  });

  it('drops comments and a link with an empty text', () => {
    expect(htmlToMarkdown('<p>x<!-- <b>no</b> --><a href="https://a.uz"> </a>y</p>')).toBe('x y');
  });
});
