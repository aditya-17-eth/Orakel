import { cn } from "@/lib/utils";

// Two market paths meet at the final settlement.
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
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 8H18L33 38L26 53Z" fill="#102D38" />
      <path d="M46 8H61L37 56H24L30 44Z" fill="#00796F" />
      <path d="M45 8H61L54 22H38Z" fill="#2265D8" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <LogoMark size={32} className="text-foreground" />
      <span className="text-[19px] font-semibold tracking-[-0.02em]">Valantyr</span>
    </span>
  );
}
