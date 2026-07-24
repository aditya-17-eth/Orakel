"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@/components/WalletProvider";
import { Avatar } from "@/components/Avatar";
import { fetchProfile } from "@/lib/api";

/** Connected wallet's avatar + name, linking to the profile editor. */
export function ProfileBadge() {
  const { address, connected } = useWallet();
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");

  useEffect(() => {
    if (!connected || !address) {
      queueMicrotask(() => {
        setName("");
        setAvatarUrl("");
      });
      return;
    }
    let cancelled = false;
    fetchProfile(address).then((r) => {
      if (cancelled) return;
      if (r.status === "ok" && r.profile) {
        setName(r.profile.displayName);
        setAvatarUrl(r.profile.avatarUrl);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [connected, address]);

  if (!connected || !address) return null;

  return (
    <Link
      href="/profile"
      title="Your profile"
      className="flex items-center gap-2 rounded-full border border-border-strong bg-surface py-1 pl-1 pr-1 transition-colors hover:border-muted-fg sm:pr-2.5"
    >
      <Avatar address={address} avatarUrl={avatarUrl} size={24} />
      {name && (
        <span className="hidden max-w-[110px] truncate text-xs font-medium text-secondary-fg sm:block">
          {name}
        </span>
      )}
    </Link>
  );
}
