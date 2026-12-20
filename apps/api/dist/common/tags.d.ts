import { PrismaClient } from '@prisma/client';
export declare function connectTags(names: string[]): {
    where: {
        slug: string;
    };
    create: {
        slug: string;
        name: string;
    };
}[];
export declare function withTagRetry<T>(write: () => Promise<T>): Promise<T>;
type TagDb = Pick<PrismaClient, 'tag'>;
export declare function tagIdsOf(db: TagDb, owner: {
    projectId: string;
} | {
    experienceId: string;
}): Promise<string[]>;
export declare function deleteUnusedTags(db: TagDb, ids: string[]): Promise<number>;
export {};
