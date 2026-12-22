/**
 * The word a member types to delete their account. It is the same in every
 * language, so every translation has to ask for exactly this word
 * (tests/unit/delete-confirmation.test.ts).
 */
export const DELETE_CONFIRMATION_WORD = "DELETE";

/** Phone keyboards write "Delete" or add a space; the word still counts. */
export function isDeleteConfirmed(typed: string): boolean {
  return typed.trim().toUpperCase() === DELETE_CONFIRMATION_WORD;
}
