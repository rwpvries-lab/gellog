export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;

/** Strip anything the handle format doesn't allow, without changing length rules. */
export function sanitizeUsername(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_{2,}/g, "_")
    .slice(0, USERNAME_MAX_LENGTH);
}

/**
 * Human-readable reason a handle is unusable, or null when it's well-formed.
 * Uniqueness is checked separately against the database.
 */
export function validateUsername(input: string): string | null {
  const value = input.trim();
  if (value.length < USERNAME_MIN_LENGTH) {
    return `Usernames need at least ${USERNAME_MIN_LENGTH} characters.`;
  }
  if (value.length > USERNAME_MAX_LENGTH) {
    return `Usernames can be at most ${USERNAME_MAX_LENGTH} characters.`;
  }
  if (!/^[a-z0-9_]+$/.test(value)) {
    return "Use lowercase letters, numbers and underscores only.";
  }
  if (/^_|_$/.test(value)) {
    return "Usernames can't start or end with an underscore.";
  }
  return null;
}
