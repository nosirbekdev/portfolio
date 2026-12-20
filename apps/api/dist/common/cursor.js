"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.encodeCursor = encodeCursor;
exports.decodeCursor = decodeCursor;
const common_1 = require("@nestjs/common");
function encodeCursor(keys) {
    return Buffer.from(JSON.stringify(keys)).toString('base64url');
}
const INT4_MIN = -(2 ** 31);
const INT4_MAX = 2 ** 31 - 1;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CUID = /^c[a-z0-9]{24}$/;
function decodeCursor(cursor, shape) {
    const invalid = () => new common_1.BadRequestException('cursor is not valid');
    let parsed;
    try {
        parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    }
    catch {
        throw invalid();
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
        throw invalid();
    const out = {};
    for (const [key, type] of Object.entries(shape)) {
        const value = parsed[key];
        if (type === 'number') {
            if (typeof value !== 'number' ||
                !Number.isInteger(value) ||
                value < INT4_MIN ||
                value > INT4_MAX) {
                throw invalid();
            }
            out[key] = value;
        }
        else if (type === 'date') {
            if (typeof value !== 'string' || !ISO_DATE.test(value))
                throw invalid();
            const date = new Date(value);
            if (Number.isNaN(date.getTime()) || date.toISOString() !== value)
                throw invalid();
            out[key] = date;
        }
        else if (type === 'uuid') {
            if (typeof value !== 'string' || !UUID.test(value))
                throw invalid();
            out[key] = value;
        }
        else if (type === 'cuid') {
            if (typeof value !== 'string' || !CUID.test(value))
                throw invalid();
            out[key] = value;
        }
        else {
            if (typeof value !== 'string' || value.length === 0 || value.length > 64)
                throw invalid();
            out[key] = value;
        }
    }
    return out;
}
//# sourceMappingURL=cursor.js.map