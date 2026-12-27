import { cn } from "@/lib/utils";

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
      <path fill="currentColor" d="M2 8h15v7H10v34h7v7H2zm60 0H47v7h7v34h-7v7h15zM14 19h12l6 19 6-19h12L39 47H25z"/>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("brand-display inline-block py-2 text-[25px] tracking-[-.065em] lg:text-[32px]", className)}>
      <span className="max-[380px]:hidden">[valantyr]</span>
      <span className="min-[381px]:hidden">[v]</span>
    </span>
  );
}
