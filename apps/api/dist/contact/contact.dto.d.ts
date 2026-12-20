import { DeliveryStatus } from '@prisma/client';
export declare class CreateContactDto {
    id: string;
    name: string;
    email: string;
    message: string;
    phone?: string;
    telegramUser?: string;
    website?: string;
}
export declare class ListMessagesQuery {
    cursor?: string;
    limit: number;
}
export declare class ContactMessageDto {
    id: string;
    name: string;
    email: string;
    message: string;
    phone: string | null;
    telegramUser: string | null;
    telegramStatus: DeliveryStatus;
    telegramAttempts: number;
    readAt: Date | null;
    createdAt: Date;
}
export declare class MessagePageDto {
    items: ContactMessageDto[];
    nextCursor: string | null;
}
