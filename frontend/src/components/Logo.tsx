import { cn } from "@/lib/utils";

/**
 * Orakel "aperture" mark: an outer ring (foreground) with a solid violet
 * pupil. Taken verbatim from the brand designs (viewBox 0 0 100 100).
 */
export function LogoMark({
  size = 26,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="8" />
      <circle cx="50" cy="50" r="13" fill="var(--primary)" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-[11px]", className)}>
      <LogoMark size={24} className="text-foreground" />
      <span className="text-[19px] font-semibold tracking-[-0.02em]">Orakel</span>
    </span>
  );
}
