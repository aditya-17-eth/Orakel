"use client";

import { useState } from "react";
import { identiconDataUri } from "@/lib/identicon";
import { cn } from "@/lib/utils";

/**
 * Wallet avatar: shows the user's image URL when set and loadable, otherwise a
 * deterministic identicon derived from the address. Broken image URLs fall back
 * to the identicon automatically.
 */
export function Avatar({
  address,
  avatarUrl,
  size = 32,
  className,
}: {
  address: string;
  avatarUrl?: string | null;
  size?: number;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  const src = avatarUrl && !broken ? avatarUrl : identiconDataUri(address || "?", size * 2);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      onError={() => setBroken(true)}
      className={cn("shrink-0 rounded-full border border-border-strong object-cover", className)}
      style={{ width: size, height: size }}
    />
  );
}
