import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ContactMessage } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateContactDto, ListMessagesQuery } from './contact.dto';
import { TelegramService } from './telegram.service';
export declare const MAX_ATTEMPTS = 5;
export declare class ContactService implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly telegram;
    private readonly logger;
    private timer?;
    private pausedUntil;
    private readonly sentUnsaved;
    constructor(prisma: PrismaService, telegram: TelegramService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    submit(dto: CreateContactDto): Promise<{
        id: string;
    }>;
    list(query: ListMessagesQuery): Promise<{
        items: {
            id: string;
            email: string;
            createdAt: Date;
            name: string;
            message: string;
            phone: string | null;
            telegramUser: string | null;
            telegramStatus: import(".prisma/client").$Enums.DeliveryStatus;
            telegramAttempts: number;
            readAt: Date | null;
        }[];
        nextCursor: string | null;
    }>;
    unreadCount(): Promise<{
        count: number;
    }>;
    markRead(id: string): Promise<{
        id: string;
        email: string;
        createdAt: Date;
        name: string;
        message: string;
        phone: string | null;
        telegramUser: string | null;
        telegramStatus: import(".prisma/client").$Enums.DeliveryStatus;
        telegramAttempts: number;
        readAt: Date | null;
    }>;
    remove(id: string): Promise<void>;
    retryUndelivered(): Promise<void>;
    private deliver;
    private saveSent;
}
export declare function formatForTelegram(m: ContactMessage): string;
