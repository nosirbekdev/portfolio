/** Shared by the startup bootstrap, env validation and prisma/seed.ts. */
export const ADMIN_PASSWORD_MIN_LENGTH = 12;
export const ADMIN_PASSWORD_HASH_COST = 12;

/** Why the password is unacceptable, or undefined when it is fine. Never echoes the value. */
export function adminPasswordProblem(password: string): string | undefined {
  if (password.length < ADMIN_PASSWORD_MIN_LENGTH || password.includes('change-me')) {
    return `must be at least ${ADMIN_PASSWORD_MIN_LENGTH} characters and not the placeholder`;
  }
  return undefined;
}
