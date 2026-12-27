import type { ProfileInput } from "./profile";

export const PROFILE_PREVIEW_EVENT = "valantyr:profile-preview";
export type ProfilePreview = { address: string; input: ProfileInput; pending: boolean };

export function publishProfilePreview(preview: ProfilePreview) {
  window.dispatchEvent(new CustomEvent<ProfilePreview>(PROFILE_PREVIEW_EVENT, { detail: preview }));
}
