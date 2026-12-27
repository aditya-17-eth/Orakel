"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, ExternalLink, Loader2 } from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import { Avatar } from "@/components/Avatar";
import { fetchProfile, postProfile } from "@/lib/api";
import { buildProfileChallengeXdr } from "@/lib/profile-client";
import { validateProfileInput, NAME_MAX, BIO_MAX } from "@/lib/profile";
import { config, NETWORK_LABEL } from "@/lib/stellar";
import { STELLAR_EXPERT_ACCOUNT, truncateAddr } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ProfilePage() {
  const { address } = useWallet();
  return <ProfileForm key={address ?? "guest"} />;
}

function ProfileForm() {
  const { connected, connecting, connect, address, signTransaction, getWalletNetwork } =
    useWallet();

  const [loaded, setLoaded] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!connected || !address) return;
    let cancelled = false;
    (async () => {
      const res = await fetchProfile(address);
      if (cancelled) return;
      if (res.status === "ok" && res.profile) {
        setDisplayName(res.profile.displayName);
        setAvatarUrl(res.profile.avatarUrl);
        setBio(res.profile.bio);
      } else if (res.status === "unconfigured") {
        setNotice(
          "This deployment has no profile storage. You can preview your details locally. Saving is disabled."
        );
      } else if (res.status === "error") {
        setNotice("Couldn’t load your profile. Refresh before making changes.");
      }
      setLoaded(true);
    })().catch(() => {
      if (!cancelled) setNotice("Profile unavailable. Refresh to try again.");
    });
    return () => {
      cancelled = true;
    };
  }, [connected, address]);

  async function handleSave() {
    if (!address) return;
    const v = validateProfileInput({ displayName, avatarUrl, bio });
    if (!v.ok) {
      setError(v.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const net = await getWalletNetwork();
      if (net !== config.networkPassphrase) {
        setError(`Switch your wallet to Stellar ${NETWORK_LABEL}, then save again.`);
        return;
      }
      const issuedAt = Date.now();
      const xdr = await buildProfileChallengeXdr(address, v.value, issuedAt);

      let signedXdr: string;
      try {
        signedXdr = await signTransaction(xdr);
      } catch (e) {
        const msg = (e instanceof Error ? e.message : String(e)).toLowerCase();
        if (/reject|denied|declin|cancel/.test(msg)) {
          toast.message("Signing cancelled");
          return;
        }
        setError("Couldn’t sign the update. Unlock your wallet and retry.");
        return;
      }

      const res = await postProfile({
        address,
        displayName: v.value.displayName,
        avatarUrl: v.value.avatarUrl,
        bio: v.value.bio,
        issuedAt,
        signedXdr,
      });
      if (res.ok) {
        toast.success("Profile saved");
        setNotice(null);
      } else {
        setError(res.error);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (!connected) {
    return (
      <div className="mx-auto max-w-xl px-5 py-14 sm:px-10">
        <Eyebrow />
        <h1 className="mt-4 text-3xl font-semibold tracking-[-0.02em]">Your profile</h1>
        <div className="mt-8 rounded-xl border border-dashed border-border-strong bg-surface/40 px-6 py-12 text-center">
          <p className="text-sm text-muted-fg">
            Connect your wallet to set a display name and avatar.
          </p>
          <button
            onClick={() => void connect().catch(() => {})}
            disabled={connecting}
            className="mt-4 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {connecting ? "Connecting…" : "Connect wallet"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-14 sm:px-10">
      <Eyebrow />
      <h1 className="mt-4 text-3xl font-semibold tracking-[-0.02em]">Your profile</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-fg">
        A display name and avatar for your wallet, shown across Valantyr. Saving
        requires a signature from this wallet — proof you own it.
      </p>

      {/* Identity header */}
      <div className="mt-8 flex items-center gap-4 rounded-xl border border-border bg-surface p-5">
        <Avatar address={address ?? ""} avatarUrl={avatarUrl} size={56} />
        <div className="min-w-0">
          <div className="truncate text-base font-semibold">
            {displayName || "Unnamed"}
          </div>
          {address && (
            <a
              href={STELLAR_EXPERT_ACCOUNT(address)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-xs text-primary hover:text-primary-hover"
            >
              {truncateAddr(address, 6, 6)}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      {notice && (
        <div className="mt-4 rounded-lg border border-warning/40 bg-warning/5 px-4 py-3 text-sm text-secondary-fg">
          {notice}
        </div>
      )}

      {/* Form */}
      <div className="mt-6 space-y-5 rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Display name</Label>
            <span className="font-mono text-[10px] text-dim">
              {displayName.length}/{NAME_MAX}
            </span>
          </div>
          <Input
            placeholder="satoshi"
            value={displayName}
            maxLength={NAME_MAX}
            onChange={(e) => {
              setDisplayName(e.target.value);
              setError(null);
            }}
            disabled={!loaded}
          />
        </div>

        <div className="space-y-2">
          <Label>Avatar image URL</Label>
          <Input
            placeholder="https://… (leave blank to use your identicon)"
            value={avatarUrl}
            onChange={(e) => {
              setAvatarUrl(e.target.value);
              setError(null);
            }}
            disabled={!loaded}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Bio</Label>
            <span className="font-mono text-[10px] text-dim">
              {bio.length}/{BIO_MAX}
            </span>
          </div>
          <textarea
            placeholder="A line about you."
            value={bio}
            maxLength={BIO_MAX}
            onChange={(e) => {
              setBio(e.target.value);
              setError(null);
            }}
            disabled={!loaded}
            rows={3}
            className="w-full resize-none rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground placeholder:text-dim focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-50"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-no/40 bg-no/5 px-3 py-2 text-sm text-no">
            {error}
          </div>
        )}

        <button
          onClick={() => void handleSave()}
          disabled={saving || !loaded || !!notice}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Saving…
            </>
          ) : (
            <>
              <Check className="h-4 w-4" /> Save profile
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function Eyebrow() {
  return (
    <div className="font-mono text-xs uppercase tracking-[0.22em] text-primary">
      Profile
    </div>
  );
}
