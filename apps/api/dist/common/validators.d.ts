import { ValidationOptions } from 'class-validator';
export declare function IsLinkTarget(options?: ValidationOptions): (object: object, propertyName: string) => void;
export declare function isLinkTarget(value: unknown): boolean;
export declare function isMailto(value: string): boolean;
export declare function IsTranslationSet(): <TFunction extends Function, Y>(target: TFunction | object, propertyKey?: string | symbol, descriptor?: TypedPropertyDescriptor<Y>) => void;
