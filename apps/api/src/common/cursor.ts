import { BadRequestException } from '@nestjs/common';

/**
 * Opaque page cursors: the sort keys of the last row returned plus its id, as base64url
 * JSON. The next page is found by comparing keys, not by locating that row, so a row that
 * was deleted or unpublished in between cannot end the list early or skip another row.
 * base64url needs no escaping in a query string.
 */
export function encodeCursor(keys: Record<string, string | number>): string {
  return Buffer.from(JSON.stringify(keys)).toString('base64url');
}

/**
 * - number: an integer that fits a Postgres INT4 column
 * - date: an ISO timestamp exactly as Date#toISOString writes it
 * - uuid: a UUID (columns of type @db.Uuid)
 * - cuid: an id made by Prisma's cuid()
 * - string: any non-empty string of at most 64 characters
 */
type KeyType = 'string' | 'number' | 'date' | 'uuid' | 'cuid';
type Decoded<T extends Record<string, KeyType>> = {
  [K in keyof T]: T[K] extends 'number' ? number : T[K] extends 'date' ? Date : string;
};

const INT4_MIN = -(2 ** 31);
const INT4_MAX = 2 ** 31 - 1;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CUID = /^c[a-z0-9]{24}$/;

/**
 * Reads a cursor made by encodeCursor. `shape` names each key and its expected type;
 * anything else is answered with 400, never with a server error. The checks are as strict
 * as the columns compared against, so no crafted value reaches the database and fails there.
 */
export function decodeCursor<T extends Record<string, KeyType>>(cursor: string, shape: T): Decoded<T> {
  const invalid = () => new BadRequestException('cursor is not valid');
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw invalid();
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw invalid();

  const out: Record<string, unknown> = {};
  for (const [key, type] of Object.entries(shape)) {
    const value = (parsed as Record<string, unknown>)[key];
    if (type === 'number') {
      if (
        typeof value !== 'number' ||
        !Number.isInteger(value) ||
        value < INT4_MIN ||
        value > INT4_MAX
      ) {
        throw invalid();
      }
      out[key] = value;
    } else if (type === 'date') {
      if (typeof value !== 'string' || !ISO_DATE.test(value)) throw invalid();
      const date = new Date(value);
      // The round trip also refuses dates that do not exist, such as February 30.
      if (Number.isNaN(date.getTime()) || date.toISOString() !== value) throw invalid();
      out[key] = date;
    } else if (type === 'uuid') {
      if (typeof value !== 'string' || !UUID.test(value)) throw invalid();
      out[key] = value;
    } else if (type === 'cuid') {
      if (typeof value !== 'string' || !CUID.test(value)) throw invalid();
      out[key] = value;
    } else {
      if (typeof value !== 'string' || value.length === 0 || value.length > 64) throw invalid();
      out[key] = value;
    }
  }
  return out as Decoded<T>;
}
