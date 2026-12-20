export declare class Env {
    NODE_ENV: 'development' | 'test' | 'production';
    PORT: number;
    DATABASE_URL: string;
    CORS_ORIGIN: string;
    JWT_SECRET: string;
    ACCESS_TOKEN_TTL_SECONDS: number;
    REFRESH_TOKEN_TTL_DAYS: number;
    TRUST_PROXY: boolean;
    PROXY_SECRET?: string;
    ADMIN_EMAIL?: string;
    ADMIN_PASSWORD?: string;
    TG_BOT_API?: string;
    TG_CHAT_ID?: string;
    WEB_REVALIDATE_URL?: string;
    WEB_REVALIDATE_SECRET?: string;
}
export declare function validateEnv(raw: Record<string, unknown>): Env;
