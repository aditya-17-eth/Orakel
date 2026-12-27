"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, ExternalLink, Loader2, UserRound } from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import { Avatar } from "@/components/Avatar";
import { fetchProfile, postProfile } from "@/lib/api";
import { buildProfileChallengeXdr } from "@/lib/profile-client";
import { validateProfileInput, NAME_MAX, BIO_MAX, type ProfileInput } from "@/lib/profile";
import { publishProfilePreview } from "@/lib/profile-preview";
import { getUsdcBalance } from "@/lib/contract";
import { config, ASSET_LABEL, NETWORK_LABEL } from "@/lib/stellar";
import { IS_P1 } from "@/lib/networks";
import { STELLAR_EXPERT_ACCOUNT, truncateAddr } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

const empty: ProfileInput = { displayName: "", avatarUrl: "", bio: "" };

export default function ProfilePage() {
  const { address } = useWallet();
  return <ProfileForm key={address ?? "guest"} />;
}

function ProfileForm() {
  const { ready, connected, connecting, connect, address, signTransaction, getWalletNetwork } = useWallet();
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState<ProfileInput>(empty);
  const [saved, setSaved] = useState<ProfileInput>(empty);
  const [balance, setBalance] = useState<number | null | undefined>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!address) return;
    let active = true;
    fetchProfile(address).then(result => {
      if (!active) return;
      if (result.status === "ok") {
        const input = result.profile ?? empty;
        setSaved(input);
        setDraft(input);
        setNotice(null);
      } else {
        setNotice(result.status === "unconfigured" ? "Profile storage is not configured for this deployment." : "Your profile could not be loaded.");
      }
      setLoaded(true);
    });
    getUsdcBalance(address).then(value => { if (active) setBalance(value); });
    return () => { active = false; };
  }, [address, attempt]);

  const changed = draft.displayName !== saved.displayName || draft.avatarUrl !== saved.avatarUrl || draft.bio !== saved.bio;
  function setField(key: keyof ProfileInput, value: string) {
    setDraft(old => ({ ...old, [key]: value }));
    setError(null);
  }

  async function save() {
    if (!address || saving || !loaded || notice) return;
    const validation = validateProfileInput(draft);
    if (!validation.ok) { setError(validation.error); return; }
    setSaving(true);
    setError(null);
    let optimistic = false;
    try {
      if (await getWalletNetwork() !== config.networkPassphrase) throw new Error("Switch your wallet to " + NETWORK_LABEL + " and try again.");
      const issuedAt = Date.now();
      const challenge = await buildProfileChallengeXdr(address, validation.value, issuedAt);
      const signedXdr = await signTransaction(challenge);
      publishProfilePreview({ address, input: validation.value, pending: true });
      optimistic = true;
      const response = await postProfile({ address, ...validation.value, issuedAt, signedXdr });
      if (!response.ok) throw new Error(response.error);
      setSaved(validation.value);
      setDraft(validation.value);
      publishProfilePreview({ address, input: validation.value, pending: false });
      toast.success("Profile saved");
    } catch (error) {
      if (optimistic) publishProfilePreview({ address, input: saved, pending: false });
      const message = error instanceof Error ? error.message : "Profile update failed.";
      if (/reject|denied|declin|cancel/i.test(message)) toast.message("Signing cancelled");
      else setError(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mx-auto max-w-[1000px] px-4 py-8 sm:px-8 sm:py-12">
      <h1 className="text-[28px] font-bold leading-[34px]">Your profile</h1>
      <p className="mt-2 text-sm text-muted-foreground">Manage your wallet identity and see your available trading balance.</p>
      {!ready || (connected && !loaded) ? (
        <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]" role="status" aria-label="Loading profile">
          <Skeleton className="h-64 rounded-lg"/><Skeleton className="h-96 rounded-lg"/>
        </div>
      ) : !connected || !address ? (
        <div className="mt-6 flex min-h-[320px] flex-col items-center justify-center rounded-lg border bg-card p-6 text-center">
          <span className="grid size-14 place-items-center rounded-lg border bg-background text-brand-link"><UserRound size={26}/></span>
          <h2 className="mt-4 text-xl font-bold">Connect your wallet</h2>
          <p className="mt-2 max-w-[42ch] text-sm leading-5 text-muted-foreground">Your profile, positions and balance are linked to your wallet account.</p>
          <button type="button" disabled={connecting} onClick={() => void connect().catch(() => toast.error("Wallet connection unavailable."))}
            className="mt-5 min-h-11 rounded-md bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary-hover disabled:opacity-60">{connecting ? "Connecting…" : "Connect wallet"}</button>
        </div>
      ) : (
        <div className="mt-6 grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <aside className="space-y-4">
            <div className="rounded-lg border bg-card p-5">
              <div className="flex items-start gap-3">
                <Avatar address={address} avatarUrl={draft.avatarUrl} size={60}/>
                <div className="min-w-0">
                  <h2 className="break-words text-xl font-bold">{draft.displayName || "Unnamed account"}</h2>
                  <span className="text-xs text-muted-foreground">{changed ? "Profile preview" : "Wallet profile"}</span>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <a href={STELLAR_EXPERT_ACCOUNT(address)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-link hover:underline">{truncateAddr(address, 6, 6)} <ExternalLink size={12}/></a>
                    <button type="button" aria-label="Copy wallet address" className="grid size-8 place-items-center rounded-md border bg-background"
                      onClick={() => void navigator.clipboard.writeText(address).then(() => toast.success("Address copied")).catch(() => toast.error("Copy unavailable"))}><Copy size={14}/></button>
                  </div>
                </div>
              </div>
              {draft.bio && <p className="mt-4 break-words text-sm leading-5 text-muted-foreground">{draft.bio}</p>}
            </div>
            <div className="rounded-lg border bg-card p-5">
              <h2 className="text-sm font-bold text-muted-foreground">Available balance</h2>
              {balance === undefined ? <Skeleton className="mt-2 h-8 w-36"/> : <p className="mt-2 break-words text-2xl font-bold tabular-nums">{balance == null ? "Unavailable" : balance.toLocaleString("en-US", { maximumFractionDigits: 7 }) + " " + ASSET_LABEL}</p>}
              <p className="mt-2 text-xs text-muted-foreground">{NETWORK_LABEL}</p>
              <div className="mt-4 grid gap-2">
                {IS_P1 && <Link href="/faucet" className="flex min-h-11 items-center justify-center rounded-md bg-primary px-3 text-sm font-bold text-primary-foreground hover:bg-primary-hover">Get test VUSD</Link>}
                <Link href="/portfolio" className="flex min-h-11 items-center justify-center rounded-md border bg-background px-3 text-sm font-bold hover:border-primary">View portfolio</Link>
              </div>
            </div>
          </aside>
          <div className="space-y-4 rounded-lg border bg-card p-5 sm:p-6">
            <div>
              <h2 className="text-xl font-bold">Edit profile</h2>
              <p className="mt-1 text-sm text-muted-foreground">Saving requires a wallet signature. Your bio and display name can be shown publicly.</p>
            </div>
            {notice && <div className="rounded-md border border-warning/30 bg-warning/5 p-3 text-sm" role="alert">{notice}<button className="ml-2 font-bold text-brand-link underline" onClick={() => { setLoaded(false); setAttempt(n => n + 1); }}>Retry</button></div>}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2"><Label htmlFor="profile-name">Display name</Label><span className="text-xs text-muted-foreground">{draft.displayName.length}/{NAME_MAX}</span></div>
              <Input id="profile-name" value={draft.displayName} placeholder="Your name" maxLength={NAME_MAX} onChange={e => setField("displayName", e.target.value)} disabled={saving || !!notice}/>
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-avatar">Avatar image URL</Label>
              <Input id="profile-avatar" type="url" placeholder="https://…" value={draft.avatarUrl} onChange={e => setField("avatarUrl", e.target.value)} disabled={saving || !!notice}/>
              <p className="text-xs text-muted-foreground">Leave blank to use your wallet identicon.</p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2"><Label htmlFor="profile-bio">Bio</Label><span className="text-xs text-muted-foreground">{draft.bio.length}/{BIO_MAX}</span></div>
              <textarea id="profile-bio" value={draft.bio} rows={4} maxLength={BIO_MAX} onChange={e => setField("bio", e.target.value)} disabled={saving || !!notice}
                className="w-full resize-y rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground disabled:opacity-60" placeholder="A short introduction"/>
            </div>
            {error && <p role="alert" className="rounded-md border border-no/30 bg-no/5 p-3 text-sm text-no">{error}</p>}
            <button type="button" onClick={() => void save()} disabled={saving || !!notice || !changed}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary-hover disabled:opacity-60">
              {saving ? <><Loader2 className="size-4 motion-safe:animate-spin"/> Saving profile…</> : <><Check size={16}/> Save profile</>}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
