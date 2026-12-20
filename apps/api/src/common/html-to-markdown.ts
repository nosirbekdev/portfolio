const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? match;
    const point =
      code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return Number.isFinite(point) && point <= 0x10ffff ? String.fromCodePoint(point) : match;
  });
}

/** Text of each <p> in a rich-text field, which is how the old CMS stored tag lists. */
export function paragraphTexts(html: string): string[] {
  return [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => decodeEntities(m[1].replace(/<[^>]+>/g, '')).trim())
    .filter(Boolean);
}

// Stands for one space of list indentation until lines are trimmed, then becomes a space.
const INDENT = '\u0000';

type Inline = 'strong' | 'em' | 'code' | 'a' | 'h';
interface Frame {
  kind: Inline;
  out: string;
  level?: number;
  href?: string | null;
}
interface List {
  kind: 'ul' | 'ol';
  counter: number;
}

const INLINE_TAGS: Record<string, Inline> = {
  strong: 'strong',
  b: 'strong',
  em: 'em',
  i: 'em',
  code: 'code',
  a: 'a',
};

/**
 * Converts the small set of tags the old CMS emitted (p, br, strong, em, code, h1-h6,
 * ul/ol/li, a, div) to Markdown. Any other tag is dropped and its text kept. Text is
 * decoded once, after the tags are gone, and every "<" in it is escaped, so an encoded
 * "&lt;script&gt;" stays visible text and no HTML can survive into the description.
 */
export function htmlToMarkdown(html: string): string {
  const frames: Frame[] = [];
  const lists: List[] = [];
  let root = '';

  const emit = (text: string) => {
    if (frames.length) frames[frames.length - 1].out += text;
    else root += text;
  };
  const inCode = () => frames.some((f) => f.kind === 'code');

  const close = (kind: Inline) => {
    const index = frames.map((f) => f.kind).lastIndexOf(kind);
    if (index === -1) return; // A closing tag without its opening one is dropped.
    // Anything left open inside is closed with it.
    while (frames.length > index + 1) finish(frames.pop()!);
    finish(frames.pop()!);
  };

  const finish = (frame: Frame) => {
    const text = frame.out.trim();
    // Empty emphasis ("<strong> </strong>") would print stray "****"; keep its space only.
    const spacing = frame.out.length > 0 && !text ? ' ' : '';
    switch (frame.kind) {
      case 'strong':
        return emit(text ? `**${text}**` : spacing);
      case 'em':
        return emit(text ? `*${text}*` : spacing);
      case 'code':
        return emit(text ? `\`${text.replace(/`/g, "'")}\`` : spacing);
      case 'a':
        return emit(frame.href && text ? `[${text}](${frame.href})` : frame.out);
      case 'h':
        return emit(text ? `\n\n${'#'.repeat(frame.level ?? 1)} ${text}\n\n` : '');
    }
  };

  const tokens = html.matchAll(/<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|[^<]+|</g);
  for (const [token, slash, rawName, attrs] of tokens) {
    if (token.startsWith('<!--')) continue;
    if (!rawName) {
      // Text, including a lone "<" that starts no tag.
      const text = decodeEntities(token.replace(/\r?\n/g, ' '));
      // A backslash is escaped too, so a "\" in the text cannot cancel the escape of "<".
      emit(inCode() ? text : text.replace(/[\\<]/g, (c) => `\\${c}`));
      continue;
    }

    const name = rawName.toLowerCase();
    const closing = slash === '/';
    const inline = INLINE_TAGS[name] ?? (/^h[1-6]$/.test(name) ? 'h' : undefined);

    if (inline) {
      if (closing) close(inline);
      else frames.push({ kind: inline, out: '', level: Number(name[1]), href: linkTarget(attrs) });
    } else if (name === 'ul' || name === 'ol') {
      // A nested list continues its parent; each of its items starts its own line.
      if (closing) {
        lists.pop();
        if (!lists.length) emit('\n\n');
      } else {
        if (!lists.length) emit('\n\n');
        lists.push({ kind: name, counter: 0 });
      }
    } else if (name === 'li') {
      const list = lists[lists.length - 1];
      if (closing || !list) continue;
      list.counter += 1;
      // A nested item is indented to the text of the item that holds it.
      const indent = lists.slice(0, -1).reduce((width, l) => width + marker(l).length, 0);
      emit(`\n${INDENT.repeat(indent)}${marker(list)}`);
    } else if (name === 'br') {
      emit('  \n');
    } else if (closing && (name === 'p' || name === 'div')) {
      emit('\n\n');
    }
  }
  while (frames.length) finish(frames.pop()!);

  return root
    .split('\n')
    .map((line) => (line.endsWith('  ') ? `${line.trim()}  ` : line.trim()))
    .map((line) => line.replace(/^\u0000+/, (marks) => ' '.repeat(marks.length)))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function marker(list: List): string {
  return list.kind === 'ol' ? `${list.counter}. ` : '- ';
}

/** The href of an <a>, only when it is an http(s) address, made safe for Markdown. */
function linkTarget(attrs: string): string | null {
  const href = /\bhref\s*=\s*"([^"]*)"/i.exec(attrs)?.[1];
  if (!href) return null;
  const url = decodeEntities(href).trim();
  if (!/^https?:\/\//i.test(url)) return null;
  return url.replace(/[\s()<>]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}
