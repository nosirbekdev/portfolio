import { PrismaClient } from '@prisma/client';
export declare function uploadIdsIn(values: (string | null | undefined)[]): string[];
type Db = Pick<PrismaClient, '$executeRaw'>;
export declare function releaseUploads(db: Db, ids: string[]): Promise<number>;
export declare function sweepUnreferencedUploads(db: Db, olderThan: Date): Promise<number>;
export {};
