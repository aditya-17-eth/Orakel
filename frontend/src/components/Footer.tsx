import Link from "next/link";
import { LogoMark } from "./Logo";
import { GithubIcon, XIcon } from "./icons";
import { NETWORK_LABEL, CONTRACT_ID } from "@/lib/stellar";

const REPO = "https://github.com/aditya-17-eth/Orakel";
const CONTRACT_EXPLORER = `https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`;

function ColLink({ href, children }: { href: string; children: React.ReactNode }) {
  const external = href.startsWith("http");
  const className =
    "text-sm text-muted-fg transition-colors hover:text-secondary-fg";
  return external ? (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      {children}
    </a>
  ) : (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-border bg-background-deep">
      <div className="mx-auto max-w-[1320px] px-4 pb-28 pt-12 sm:px-10 md:pb-12">
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {/* Brand */}
          <div className="col-span-2 sm:col-span-1">
            <div className="flex items-center gap-2.5">
              <LogoMark size={22} className="text-foreground" />
              <span className="text-[17px] font-semibold tracking-[-0.02em]">Orakel</span>
            </div>
            <p className="mt-3 max-w-[220px] text-sm leading-relaxed text-muted-fg">
              Prediction markets with a challenge layer, settled on-chain.
            </p>
          </div>

          {/* Product */}
          <div className="flex flex-col gap-3">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
              Product
            </div>
            <ColLink href="/markets">Markets</ColLink>
            <ColLink href="/portfolio">Portfolio</ColLink>
            <ColLink href="/watchlist">Watchlist & alerts</ColLink>
            <ColLink href="/leaderboard">Leaderboard</ColLink>
            <span className="flex items-center gap-2">
              <ColLink href="/leverage">Leverage</ColLink>
              <span className="rounded-full border border-border-strong px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide text-dim">
                Preview
              </span>
            </span>
          </div>

          {/* Protocol */}
          <div className="flex flex-col gap-3">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
              Protocol
            </div>
            <ColLink href="/whitepaper">Whitepaper</ColLink>
            <ColLink href="/status">Protocol status</ColLink>
            <ColLink href="/onboarding">Testnet setup</ColLink>
            <ColLink href={CONTRACT_EXPLORER}>Contract ↗</ColLink>
            <ColLink href={`${REPO}/blob/master/README.md`}>Readme ↗</ColLink>
            <span className="text-sm text-dim">Built on Stellar / Soroban</span>
          </div>

          {/* Community */}
          <div className="flex flex-col gap-3">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
              Community
            </div>
            <a
              href="https://github.com/aditya-17-eth/Orakel.git"
              target="_blank"
              rel="noreferrer"
              aria-label="Orakel on GitHub"
              className="flex items-center gap-2 text-sm text-muted-fg transition-colors hover:text-secondary-fg"
            >
              <GithubIcon className="h-4 w-4" /> GitHub
            </a>
            <a
              href="https://x.com/OrakelLabs"
              target="_blank"
              rel="noreferrer"
              aria-label="Orakel on X"
              className="flex items-center gap-2 text-sm text-muted-fg transition-colors hover:text-secondary-fg"
            >
              <XIcon className="h-3.5 w-3.5" /> @OrakelLabs
            </a>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 sm:flex-row">
          <div className="flex items-center gap-2 text-dim">
            <LogoMark size={16} className="text-dim" />
            <span className="font-mono text-[11px]">
              {NETWORK_LABEL} — not financial advice
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-muted-fg">
            <span className="h-1.5 w-1.5 rounded-full bg-yes" />
            {NETWORK_LABEL}
          </div>
        </div>
      </div>
    </footer>
  );
}
