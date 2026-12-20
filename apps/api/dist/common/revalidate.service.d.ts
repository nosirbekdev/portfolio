import { ConfigService } from '@nestjs/config';
export type ContentTag = 'profile' | 'projects' | 'categories' | 'experiences';
export declare class RevalidateService {
    private readonly config;
    private readonly logger;
    constructor(config: ConfigService);
    notify(...tags: ContentTag[]): Promise<void>;
}
