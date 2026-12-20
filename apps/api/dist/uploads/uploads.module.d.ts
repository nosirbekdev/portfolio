import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
export declare const MAX_UPLOAD_BYTES: number;
interface IncomingFile {
    buffer: Buffer;
    size: number;
}
export declare class UploadsService implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly logger;
    private timer?;
    constructor(prisma: PrismaService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    sweep(): Promise<number>;
    store(file: IncomingFile | undefined): Promise<{
        id: string;
        mime: string;
        size: number;
    }>;
    read(id: string): Promise<{
        id: string;
        createdAt: Date;
        data: Buffer;
        mime: string;
        size: number;
    }>;
}
export declare class UploadsModule {
}
export {};
