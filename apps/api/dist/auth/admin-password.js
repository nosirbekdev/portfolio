"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ADMIN_PASSWORD_HASH_COST = exports.ADMIN_PASSWORD_MIN_LENGTH = void 0;
exports.adminPasswordProblem = adminPasswordProblem;
exports.ADMIN_PASSWORD_MIN_LENGTH = 12;
exports.ADMIN_PASSWORD_HASH_COST = 12;
function adminPasswordProblem(password) {
    if (password.length < exports.ADMIN_PASSWORD_MIN_LENGTH || password.includes('change-me')) {
        return `must be at least ${exports.ADMIN_PASSWORD_MIN_LENGTH} characters and not the placeholder`;
    }
    return undefined;
}
//# sourceMappingURL=admin-password.js.map