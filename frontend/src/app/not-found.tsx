import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-5 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
        404
      </p>
      <h1 className="mt-4 text-3xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-muted-fg">
        The requested Orakel page does not exist.
      </p>
      <Link className={buttonVariants({ className: "mt-6" })} href="/markets">
        Browse markets
      </Link>
    </div>
  );
}
