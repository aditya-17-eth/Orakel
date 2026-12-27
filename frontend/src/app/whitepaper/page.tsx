import fs from "node:fs";
import Link from "next/link";
import path from "node:path";
import type { Metadata } from "next";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import { AdversarialRun } from "@/components/whitepaper/AdversarialRun";
import { ProtocolPaper, protocolHeadings } from "@/components/whitepaper/ProtocolPaper";
import { Toc } from "@/components/whitepaper/Toc";
import { loadAdversarialRun } from "@/lib/adversarial-run.server";

export const metadata: Metadata = {
  title: "Valantyr protocol whitepaper",
  description:
    "The mathematics of Valantyr’s prediction markets, from complete sets and price formation to bonded settlement and payout claims on Stellar.",
};

const ADVERSARIAL_MARKER = "<!--ADVERSARIAL_RUN-->";
const headings = [...protocolHeadings, { id: "orakel-archive", text: "Original Orakel draft", level: 2 }];

function loadWhitepaper(): string {
  return fs.readFileSync(
    path.join(process.cwd(), "content", "whitepaper.md"),
    "utf8"
  );
}

const markdownComponents: Components = {
  h2: ({ id, children }) => (
    <h2
      id={id}
      className="group mt-14 scroll-mt-24 text-2xl font-semibold tracking-[-0.02em] text-foreground first:mt-0 sm:text-[28px]"
    >
      {children}
      <a
        href={`#${id}`}
        aria-label="Anchor link to this section"
        className="ml-2 align-middle text-primary opacity-0 transition-opacity group-hover:opacity-100"
      >
        #
      </a>
    </h2>
  ),
  h3: ({ id, children }) => (
    <h3
      id={id}
      className="group mt-10 scroll-mt-24 text-lg font-semibold tracking-[-0.01em] text-foreground"
    >
      {children}
      <a
        href={`#${id}`}
        aria-label="Anchor link to this section"
        className="ml-2 align-middle text-primary opacity-0 transition-opacity group-hover:opacity-100"
      >
        #
      </a>
    </h3>
  ),
  p: ({ children }) => (
    <p className="mt-5 leading-relaxed text-secondary-fg">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="mt-5 list-disc space-y-2 pl-6 text-secondary-fg marker:text-dim">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mt-5 list-decimal space-y-2 pl-6 text-secondary-fg marker:text-dim">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  a: ({ href, children }) => {
    const external = href?.startsWith("http");
    return (
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
        className="font-medium text-primary underline decoration-primary/40 underline-offset-2 transition-colors hover:text-primary-hover"
      >
        {children}
      </a>
    );
  },
  blockquote: ({ children }) => (
    <blockquote className="mt-6 rounded-r-lg border-l-2 border-primary bg-surface/60 px-5 py-3 text-secondary-fg [&_p]:mt-0 [&_p+p]:mt-3">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-10 border-border" />,
  code: ({ children }) => (
    <code className="rounded bg-surface-raised px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="mt-5 overflow-x-auto rounded-lg border border-border bg-surface p-4 font-mono text-sm text-secondary-fg">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="mt-6 overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-surface text-left">{children}</thead>
  ),
  th: ({ children }) => (
    <th className="border-b border-border px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-dim">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-border px-4 py-2.5 align-top text-secondary-fg [&_code]:text-xs">
      {children}
    </td>
  ),
};

function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeSlug]}
      components={markdownComponents}
    >
      {children}
    </ReactMarkdown>
  );
}

export default function WhitepaperPage() {
  const [before, after] = loadWhitepaper().split(ADVERSARIAL_MARKER);
  const run = loadAdversarialRun();

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-8 sm:py-12">
      <header className="overflow-hidden rounded-lg bg-primary px-5 py-8 text-primary-foreground sm:px-10 sm:py-12 lg:grid lg:grid-cols-[1.6fr_1fr] lg:items-end lg:gap-10">
        <div>
          <h1 className="max-w-[13ch] text-[clamp(2.7rem,7vw,5.5rem)] font-black leading-[0.98] tracking-[-0.055em]">
            Valantyr whitepaper
          </h1>
          <p className="mt-5 max-w-lg text-base leading-7 sm:text-lg">
            How YES and NO shares are priced, how an outcome is challenged, and how a position becomes a payout.
          </p>
        </div>
        <p className="mt-7 border-t border-current/35 pt-4 text-sm leading-relaxed lg:mt-0">
          <span className="block font-bold">Stellar testnet · Full Orbit edition</span>
          <Link href="/#records" className="underline decoration-current/65 underline-offset-4 hover:decoration-current">
            Inspect the settlement records
          </Link>
        </p>
      </header>

      <div className="mt-8 gap-10 lg:mt-14 lg:grid lg:grid-cols-[212px_minmax(0,1fr)]">
        <aside className="mb-8 lg:mb-0">
          <div className="lg:sticky lg:top-24">
            <Toc headings={headings} />
          </div>
        </aside>

        <article className="min-w-0 max-w-[55rem]">
          <ProtocolPaper />
          <section id="orakel-archive" aria-labelledby="orakel-archive-heading" className="scroll-mt-24 border-t border-border pt-6">
            <h2 id="orakel-archive-heading" className="text-2xl font-extrabold tracking-tight">Original Orakel draft</h2>
            <p className="mt-2 max-w-[65ch] text-sm leading-6 text-muted-fg">The historical v0.1 draft describes the earlier Orakel deployment and its test-USDC rehearsal.</p>
            <details className="mt-4 rounded-lg border border-border bg-surface-raised px-4 sm:px-6">
              <summary className="cursor-pointer py-4 font-bold text-brand-link">Read the original draft</summary>
              <div className="max-w-[68ch] border-t border-border py-5 text-[15px]">
                <Markdown>{before}</Markdown>
                {run ? <AdversarialRun run={run} /> : (
                  <p>The original example is unavailable here. <Link href="/#records" className="text-brand-link underline">View the Valantyr records</Link>.</p>
                )}
                {after ? <Markdown>{after}</Markdown> : null}
              </div>
            </details>
          </section>
        </article>
      </div>
    </div>
  );
}
