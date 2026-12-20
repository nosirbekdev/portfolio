import { ConfigService } from '@nestjs/config';
export declare const TELEGRAM_TEXT_LIMIT = 4096;
export type SendResult = {
    ok: true;
} | {
    ok: false;
    permanent: boolean;
    retryAfterMs?: number;
};
export declare class TelegramService {
    private readonly logger;
    private readonly token?;
    private readonly chatId?;
    constructor(config: ConfigService);
    get isConfigured(): boolean;
    send(text: string): Promise<SendResult>;
}
