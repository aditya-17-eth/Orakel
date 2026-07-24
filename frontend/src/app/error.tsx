"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled application error", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-5 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-no">
        Something went wrong
      </p>
      <h1 className="mt-4 text-2xl font-semibold">The page could not be loaded.</h1>
      <p className="mt-2 text-sm text-muted-fg">
        Your wallet and funds are unaffected. Retry the page, and check the
        transaction explorer before repeating any pending transaction.
      </p>
      <Button className="mt-6" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
