"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@/components/WalletProvider";
import { Avatar } from "@/components/Avatar";
import { fetchProfile } from "@/lib/api";
import { PROFILE_PREVIEW_EVENT, type ProfilePreview } from "@/lib/profile-preview";

/** Connected wallet's avatar + name, linking to the profile editor. */
export function ProfileBadge() {
  const { address, connected } = useWallet();
  return connected && address ? <AccountBadge key={address} address={address}/> : null;
}

function AccountBadge({address}: {address: string}) {
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let updated = false;
    const receive = (event: Event) => {
      const detail = (event as CustomEvent<ProfilePreview>).detail;
      if (detail.address !== address) return;
      updated = true;
      setName(detail.input.displayName);
      setAvatarUrl(detail.input.avatarUrl);
      setPending(detail.pending);
    };
    window.addEventListener(PROFILE_PREVIEW_EVENT, receive);
    fetchProfile(address).then((r) => {
      if (cancelled || updated) return;
      if (r.status === "ok" && r.profile) {
        setName(r.profile.displayName);
        setAvatarUrl(r.profile.avatarUrl);
      }
    }).catch(() => { /* Keep the account avatar if profiles are offline. */ });
    return () => {
      cancelled = true;
      window.removeEventListener(PROFILE_PREVIEW_EVENT, receive);
    };
  }, [address]);

  return (
    <Link
      href="/profile"
      title={pending ? "Saving profile…" : name || "Your profile"} aria-label="Your profile" aria-busy={pending}
      className="flex h-10 max-w-[120px] items-center gap-2 rounded-md border bg-surface p-1.5 transition-colors hover:border-muted-fg"
    >
      <Avatar address={address} avatarUrl={avatarUrl} size={24} />
      {name && (
        <span className="hidden max-w-[75px] truncate text-xs font-medium text-secondary-fg sm:block">
          {name}
        </span>
      )}
    </Link>
  );
}
