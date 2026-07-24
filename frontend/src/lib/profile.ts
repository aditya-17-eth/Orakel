// Shared, dependency-free profile types + validation. Imported by both the
// client (to build the signing challenge) and the server route (to verify it),
// so keep this pure — no React, no stellar-sdk, no node APIs.

export interface Profile {
  address: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  updatedAt?: string;
}

export interface ProfileInput {
  displayName: string;
  avatarUrl: string;
  bio: string;
}

export const NAME_MAX = 40;
export const BIO_MAX = 160;
export const AVATAR_MAX = 300;

// The manageData op name + freshness window for the signed ownership challenge.
export const CHALLENGE_DATA_NAME = "orakel_profile";
export const CHALLENGE_TTL_MS = 5 * 60 * 1000;

/**
 * Canonical string the wallet signs (via a challenge tx) and the server
 * re-derives. Binds the exact profile values + timestamp to the signature, so a
 * valid signature can only authorize these exact edits within the TTL window.
 */
export function canonicalProfileString(
  address: string,
  input: ProfileInput,
  issuedAt: number
): string {
  return JSON.stringify({
    address,
    displayName: input.displayName ?? "",
    avatarUrl: input.avatarUrl ?? "",
    bio: input.bio ?? "",
    issuedAt,
  });
}

export type ValidateResult =
  | { ok: true; value: ProfileInput }
  | { ok: false; error: string };

/** Trim + length/format checks. Runs on both the client (UX) and server (trust). */
export function validateProfileInput(input: Partial<ProfileInput>): ValidateResult {
  const displayName = (input.displayName ?? "").trim();
  const avatarUrl = (input.avatarUrl ?? "").trim();
  const bio = (input.bio ?? "").trim();

  if (displayName.length > NAME_MAX) {
    return { ok: false, error: `Name must be ${NAME_MAX} characters or fewer.` };
  }
  if (bio.length > BIO_MAX) {
    return { ok: false, error: `Bio must be ${BIO_MAX} characters or fewer.` };
  }
  if (avatarUrl.length > AVATAR_MAX) {
    return { ok: false, error: "Avatar URL is too long." };
  }
  if (avatarUrl && !/^https?:\/\/.+/i.test(avatarUrl)) {
    return { ok: false, error: "Avatar URL must start with http:// or https://" };
  }
  return { ok: true, value: { displayName, avatarUrl, bio } };
}
