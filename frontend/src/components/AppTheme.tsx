"use client";

import { ThemeProvider, useTheme } from "next-themes";
import { useSyncExternalStore, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";

export function AppTheme({ children }: { children: ReactNode }) {
  return <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>{children}</ThemeProvider>;
}

const subscribe = () => () => {};

export function ThemeToggle({ full = false }: { full?: boolean }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const { resolvedTheme, setTheme } = useTheme();
  const dark = mounted && resolvedTheme === "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button type="button" onClick={() => setTheme(dark ? "light" : "dark")}
      disabled={!mounted} aria-label={label} title={label}
      className={full ? "flex min-h-11 w-full items-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-muted"
        : "grid size-10 shrink-0 place-items-center rounded-md border bg-surface text-muted-foreground hover:text-primary"}>
      {dark ? <Sun size={17} aria-hidden="true"/> : <Moon size={17} aria-hidden="true"/>}
      {full && <span>{dark ? "Light mode" : "Dark mode"}</span>}
    </button>
  );
}
