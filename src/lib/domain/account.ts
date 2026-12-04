/**
 * The rules for a player's account fields: the same at sign-up and on the
 * Account page. Usernames and emails are stored lowercase, so they are unique
 * whatever the case; "bot_" marks the AI players' accounts.
 */

export const MAX_DISPLAY_NAME_LENGTH = 30;
export const MIN_PASSWORD_LENGTH = 8;
const USERNAME_RULE = /^[a-z0-9_]{3,20}$/;
const BOT_PREFIX = 'bot_';

export const normalizeUsername = (username: string) => username.trim().toLowerCase();
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

const EMAIL_RULE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What is wrong with a (normalized) email address, or null. */
export function emailProblem(email: string): string | null {
  if (!EMAIL_RULE.test(email)) return 'Invalid email address';
  return null;
}

/** What is wrong with a (normalized) username, or null. */
export function usernameProblem(username: string): string | null {
  if (!USERNAME_RULE.test(username))
    return 'Username must be 3-20 characters, letters/numbers/underscores only';
  if (username.startsWith(BOT_PREFIX)) return 'Usernames starting with "bot_" are for AI players';
  return null;
}

/** What is wrong with a (trimmed) display name, or null. */
export function displayNameProblem(name: string): string | null {
  if (name.length === 0 || name.length > MAX_DISPLAY_NAME_LENGTH) {
    return `Display name must be 1-${MAX_DISPLAY_NAME_LENGTH} characters`;
  }
  return null;
}

/** What is wrong with a new password, or null. */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH)
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  return null;
}
