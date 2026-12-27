"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpenText,
  BellRing,
  ChartNoAxesCombined,
  FlaskConical,
  Gauge,
  Menu,
  Trophy,
  UserRound,
  WalletCards,
  Activity,
} from "lucide-react";
import { WalletConnect } from "./WalletConnect";
import { useWallet } from "./WalletProvider";
import { ProfileBadge } from "./ProfileBadge";
import { Logo } from "./Logo";
import { ADMIN_ADDRESS, NETWORK_LABEL } from "@/lib/stellar";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const navLinks = [
  { href: "/markets", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/watchlist", label: "Watchlist" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/guide", label: "Guide" },
  { href: "/leverage", label: "Simulator" },
  { href: "/whitepaper", label: "Whitepaper" },
];

const mobilePrimary = [
  { href: "/markets", label: "Markets", icon: ChartNoAxesCombined },
  { href: "/portfolio", label: "Portfolio", icon: WalletCards },
  { href: "/guide", label: "Guide", icon: BookOpenText },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const { address, connected } = useWallet();
  const [moreOpen, setMoreOpen] = useState(false);

  const links =
    ADMIN_ADDRESS && address === ADMIN_ADDRESS
      ? [...navLinks, { href: "/admin", label: "Admin" }]
      : navLinks;

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || (href === "/markets" && pathname.startsWith("/market/"));
  const moreActive = ["/leverage", "/watchlist", "/onboarding", "/status", "/leaderboard", "/whitepaper", "/profile", "/admin"].some(
    (href) => pathname.startsWith(href)
  );

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-4 sm:px-10 lg:h-[76px]">
          <div className="flex min-w-0 items-center gap-3 xl:gap-7">
            <Link
              href="/"
              aria-label="Valantyr home"
              className="rounded-md focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Logo className="max-[380px]:[&_span:last-child]:hidden [&_span:last-child]:text-[21px] lg:[&_span:last-child]:text-[24px]" />
            </Link>
            <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive(link.href) ? "page" : undefined}
                  className={cn(
                    "rounded-md px-2 xl:px-3 py-2 text-sm xl:text-[15px] font-medium transition-[background-color,color]",
                    isActive(link.href)
                      ? "bg-surface-raised text-yes-strong"
                      : "text-muted-fg hover:bg-surface hover:text-secondary-fg"
                  )}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden xl:block">
              <ProfileBadge />
            </div>
            <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted-fg sm:mr-3 sm:text-sm">
              <span className="size-2 rounded-full bg-yes" aria-hidden="true" />{NETWORK_LABEL}
            </span>
            <WalletConnect />
          </div>
        </div>
      </header>

      <nav
        aria-label="Mobile navigation"
        className="mobile-safe-bottom fixed inset-x-0 bottom-0 z-50 border-t border-border bg-surface/95 px-2 pt-2 backdrop-blur-xl lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4">
          {mobilePrimary.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium transition-colors",
                isActive(item.href)
                  ? "bg-primary/10 text-primary"
                  : "text-dim hover:bg-surface hover:text-secondary-fg"
              )}
            >
              <item.icon className="h-[18px] w-[18px]" aria-hidden="true" />
              {item.label}
            </Link>
          ))}

          <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
            <DialogTrigger
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium transition-colors",
                moreActive
                  ? "bg-primary/10 text-primary"
                  : "text-dim hover:bg-surface hover:text-secondary-fg"
              )}
              aria-label="Open more navigation"
            >
              <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
              More
            </DialogTrigger>
            <DialogContent className="!bottom-0 !left-0 !top-auto !w-full !max-w-none !translate-x-0 !translate-y-0 gap-0 rounded-b-none rounded-t-3xl border border-border bg-background p-0 pb-[env(safe-area-inset-bottom)]">
              <DialogHeader className="border-b border-border px-5 py-5">
                <DialogTitle className="text-lg">More from Valantyr</DialogTitle>
                <DialogDescription>
                  Research, rankings, and your account.
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-2 p-4">
                <MobileMenuLink
                  href="/watchlist"
                  label="Watchlist"
                  icon={BellRing}
                  active={isActive("/watchlist")}
                  onNavigate={() => setMoreOpen(false)}
                />
                <MobileMenuLink
                  href="/leaderboard"
                  label="Leaderboard"
                  icon={Trophy}
                  active={isActive("/leaderboard")}
                  onNavigate={() => setMoreOpen(false)}
                />
                <MobileMenuLink
                  href="/whitepaper"
                  label="Whitepaper"
                  icon={BookOpenText}
                  active={isActive("/whitepaper")}
                  onNavigate={() => setMoreOpen(false)}
                />
                <MobileMenuLink
                  href="/onboarding"
                  label="Testnet setup"
                  icon={FlaskConical}
                  active={isActive("/onboarding")}
                  onNavigate={() => setMoreOpen(false)}
                />
                <MobileMenuLink
                  href="/status"
                  label="Status"
                  icon={Activity}
                  active={isActive("/status")}
                  onNavigate={() => setMoreOpen(false)}
                />
                <MobileMenuLink
                  href="/leverage"
                  label="Simulator"
                  icon={Gauge}
                  active={isActive("/leverage")}
                  onNavigate={() => setMoreOpen(false)}
                />
                {connected && (
                  <MobileMenuLink
                    href="/profile"
                    label="Profile"
                    icon={UserRound}
                    active={isActive("/profile")}
                    onNavigate={() => setMoreOpen(false)}
                  />
                )}
                {ADMIN_ADDRESS && address === ADMIN_ADDRESS && (
                  <MobileMenuLink
                    href="/admin"
                    label="Admin"
                    icon={Gauge}
                    active={isActive("/admin")}
                    onNavigate={() => setMoreOpen(false)}
                  />
                )}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </nav>
    </>
  );
}

function MobileMenuLink({
  href,
  label,
  icon: Icon,
  active,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: typeof Trophy;
  active: boolean;
  onNavigate: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-24 flex-col justify-between rounded-2xl border p-4 transition-[border-color,background-color]",
        active
          ? "border-primary/40 bg-primary/10 text-primary"
          : "border-border bg-surface text-secondary-fg hover:border-border-strong"
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
      <span className="text-sm font-semibold">{label}</span>
    </Link>
  );
}
