export declare function encodeCursor(keys: Record<string, string | number>): string;
type KeyType = 'string' | 'number' | 'date' | 'uuid' | 'cuid';
type Decoded<T extends Record<string, KeyType>> = {
    [K in keyof T]: T[K] extends 'number' ? number : T[K] extends 'date' ? Date : string;
};
export declare function decodeCursor<T extends Record<string, KeyType>>(cursor: string, shape: T): Decoded<T>;
export {};
