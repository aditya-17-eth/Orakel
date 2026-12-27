"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TocHeading {
  id: string;
  text: string;
  level: number; // 2 = section, 3 = subsection
}

export function Toc({ headings }: { headings: TocHeading[] }) {
  const [activeId, setActiveId] = useState<string>(headings[0]?.id ?? "");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const els = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => el != null);
    if (els.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      // Trigger when a heading crosses the upper third of the viewport.
      { rootMargin: "-80px 0px -66% 0px", threshold: 0 }
    );

    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [headings]);

  const activeText = headings.find((h) => h.id === activeId)?.text ?? "Contents";

  return (
    <nav aria-label="Table of contents" className="text-sm">
      {/* Mobile: collapsible disclosure */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 lg:hidden"
      >
        <span className="flex flex-col items-start">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-dim">
            On this page
          </span>
          <span className="mt-0.5 line-clamp-1 text-secondary-fg">{activeText}</span>
        </span>
        <ChevronDown
          className={cn("h-4 w-4 text-muted-fg transition-transform", open && "rotate-180")}
        />
      </button>

      <ul
        className={cn(
          "mt-2 flex-col gap-0.5 lg:mt-0 lg:flex",
          open ? "flex" : "hidden lg:flex"
        )}
      >
        <li className="mb-2 hidden font-mono text-[10px] uppercase tracking-[0.14em] text-dim lg:block">
          On this page
        </li>
        {headings.map((h) => {
          const active = h.id === activeId;
          return (
            <li key={h.id}>
              <a
                href={`#${h.id}`}
                onClick={() => setOpen(false)}
                className={cn(
                  "block border-l-2 py-1 leading-snug transition-colors",
                  h.level === 3 ? "pl-6 text-[13px]" : "pl-3",
                  active
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-fg hover:text-secondary-fg"
                )}
              >
                {h.text}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
