import Link from "next/link";
import { ArrowUpRight, Droplets } from "lucide-react";
import { Logo } from "./Logo";
import { GithubIcon, XIcon } from "./icons";
import { NETWORK_LABEL, CONTRACT_ID } from "@/lib/stellar";
import { IS_P1 } from "@/lib/networks";
import { STELLAR_EXPERT_CONTRACT } from "@/lib/format";

const REPO = "https://github.com/aditya-17-eth/Orakel";

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  const style = "inline-flex min-h-9 items-center gap-1 text-sm text-muted-foreground hover:text-brand-link hover:underline";
  return href.startsWith("https://") ? (
    <a href={href} target="_blank" rel="noreferrer" className={style}>{children}<ArrowUpRight size={12} aria-hidden="true"/></a>
  ) : <Link href={href} className={style}>{children}</Link>;
}

export function Footer() {
  return (
    <footer className="border-t bg-background-deep">
      <div className="mx-auto max-w-[1320px] px-4 pb-24 pt-8 sm:px-8 lg:pb-8">
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-[minmax(0,1.5fr)_1fr_1fr_1fr]">
          <div className="col-span-2 lg:col-span-1">
            <Link href="/" aria-label="Valantyr home" className="inline-block"><Logo/></Link>
            <p className="mt-1 max-w-[38ch] text-sm leading-6 text-muted-foreground">Binary prediction markets on Stellar. Follow each outcome through verifiable settlement.</p>
            {IS_P1 && <Link href="/faucet" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-md border bg-surface px-3 text-sm font-bold text-brand-link hover:border-primary"><Droplets size={16}/> Get test VUSD</Link>}
          </div>
          <nav aria-label="Product links" className="flex flex-col">
            <h2 className="mb-1 text-sm font-bold">Product</h2>
            <FooterLink href="/markets">Markets</FooterLink>
            <FooterLink href="/portfolio">Portfolio</FooterLink>
            <FooterLink href="/leaderboard">Leaderboard</FooterLink>
            <FooterLink href="/profile">Your profile</FooterLink>
          </nav>
          <nav aria-label="Learning links" className="flex flex-col">
            <h2 className="mb-1 text-sm font-bold">Learn</h2>
            <FooterLink href="/guide">Market guide</FooterLink>
            <FooterLink href="/#records">Settlement records</FooterLink>
            <FooterLink href="/whitepaper">Whitepaper</FooterLink>
            <FooterLink href="/leverage">Simulator</FooterLink>
          </nav>
          <div className="col-span-2 flex flex-col lg:col-span-1">
            <h2 className="mb-1 text-sm font-bold">Protocol & community</h2>
            <FooterLink href={STELLAR_EXPERT_CONTRACT(CONTRACT_ID)}>Stellar contract</FooterLink>
            <FooterLink href={REPO}><GithubIcon className="size-4"/> GitHub</FooterLink>
            <FooterLink href="/developers">Developer API</FooterLink>
            <FooterLink href="https://x.com/OrakelLabs"><XIcon className="size-4"/> @OrakelLabs</FooterLink>
          </div>
        </div>
        <div className="mt-8 flex flex-col gap-3 border-t pt-5 text-xs leading-5 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>Built on Stellar · {NETWORK_LABEL === "Testnet" ? "Test assets only. No monetary value." : "Market participation carries risk."}</span>
          <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-yes" aria-hidden="true"/>Stellar {NETWORK_LABEL}</div>
        </div>
      </div>
    </footer>
  );
}
