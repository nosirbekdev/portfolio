"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IsLinkTarget = IsLinkTarget;
exports.isLinkTarget = isLinkTarget;
exports.isMailto = isMailto;
exports.IsTranslationSet = IsTranslationSet;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const i18n_1 = require("./i18n");
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
function IsLinkTarget(options) {
    return function (object, propertyName) {
        (0, class_validator_1.registerDecorator)({
            name: 'isLinkTarget',
            target: object.constructor,
            propertyName,
            options,
            validator: {
                validate: isLinkTarget,
                defaultMessage(args) {
                    return `${args.property} must be an http(s) URL or a path starting with "/"`;
                },
            },
        });
    };
}
function isLinkTarget(value) {
    if (typeof value !== 'string' || value.length > 2048)
        return false;
    if (CONTROL_CHARS.test(value))
        return false;
    if (value.startsWith('/'))
        return !value.startsWith('//') && !value.includes('\\');
    try {
        const { protocol } = new URL(value);
        return protocol === 'https:' || protocol === 'http:';
    }
    catch {
        return false;
    }
}
function isMailto(value) {
    return /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
function IsTranslationSet() {
    return (0, common_1.applyDecorators)((0, class_validator_1.ArrayMinSize)(1), (0, class_validator_1.ArrayMaxSize)(3), HasDefaultLocaleOnce());
}
function HasDefaultLocaleOnce(options) {
    return function (object, propertyName) {
        (0, class_validator_1.registerDecorator)({
            name: 'hasDefaultLocaleOnce',
            target: object.constructor,
            propertyName,
            options,
            validator: {
                validate(value) {
                    if (!Array.isArray(value))
                        return false;
                    const locales = value.map((t) => t?.locale);
                    return locales.includes(i18n_1.DEFAULT_LOCALE) && new Set(locales).size === locales.length;
                },
                defaultMessage(args) {
                    return `${args.property} must contain "${i18n_1.DEFAULT_LOCALE}" and each locale at most once`;
                },
            },
        });
    };
}
//# sourceMappingURL=validators.js.map