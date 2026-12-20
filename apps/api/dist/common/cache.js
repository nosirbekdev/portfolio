"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PublicCache = void 0;
const common_1 = require("@nestjs/common");
const PublicCache = () => (0, common_1.Header)('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
exports.PublicCache = PublicCache;
//# sourceMappingURL=cache.js.map