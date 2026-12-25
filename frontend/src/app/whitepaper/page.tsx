import fs from "node:fs";
import Link from "next/link";
import path from "node:path";
import type { Metadata } from "next";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import GithubSlugger from "github-slugger";
import { AdversarialRun } from "@/components/whitepaper/AdversarialRun";
import { Toc, type TocHeading } from "@/components/whitepaper/Toc";
import { loadAdversarialRun } from "@/lib/adversarial-run.server";

export const metadata: Metadata = {
  title: "Valantyr · Orakel whitepaper",
  description:
    "How Orakel resolves prediction markets: bonded proposal, dispute window, independent watcher, and a 2-of-3 arbiter override — proven on testnet.",
};

const VERSION = "Original draft · v0.1";
const ADVERSARIAL_MARKER = "<!--ADVERSARIAL_RUN-->";
const WORDS_PER_MINUTE = 200;

function loadWhitepaper(): string {
  return fs.readFileSync(
    path.join(process.cwd(), "content", "whitepaper.md"),
    "utf8"
  );
}

/** Build the TOC from ## / ### headings, slugged the same way rehype-slug does. */
function extractHeadings(markdown: string): TocHeading[] {
  const slugger = new GithubSlugger();
  const headings: TocHeading[] = [];
  let inFence = false;

  for (const line of markdown.split("\n")) {
    if (line.trim().startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const match = /^(#{2,3})\s+(.*)$/.exec(line);
    if (!match) continue;
    const text = match[2].trim();
    headings.push({ id: slugger.slug(text), text, level: match[1].length });
  }
  return headings;
}

function readTimeMinutes(markdown: string): number {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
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
  const markdown = loadWhitepaper();
  const headings = extractHeadings(markdown);
  const readTime = readTimeMinutes(markdown);
  const [before, after] = markdown.split(ADVERSARIAL_MARKER);
  const run = loadAdversarialRun();

  return (
    <div className="mx-auto max-w-[1320px] px-5 py-10 sm:px-10 sm:py-14">
      <header className="border-b border-border pb-8">
        <div className="font-mono text-xs uppercase tracking-[0.22em] text-primary">
          Whitepaper
        </div>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.1] tracking-[-0.03em] sm:text-5xl">
          Orakel protocol whitepaper
        </h1>
        <div className="mt-5 flex flex-wrap items-center gap-3 text-sm text-muted-fg">
          <span className="inline-flex items-center rounded-full border border-border-strong px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide text-secondary-fg">
            {VERSION}
          </span>
          <span className="font-mono text-xs">{readTime} min read</span>
        </div>
      </header>

      <div className="mt-10 gap-12 lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="mb-8 lg:mb-0">
          <div className="lg:sticky lg:top-24">
            <Toc headings={headings} />
          </div>
        </aside>

        <article className="max-w-[68ch] text-[15px]">
          <aside className="mb-8 border-l-4 border-yes bg-surface p-4">
            This historical Orakel paper predates Valantyr’s evidence commitments and resolution receipts.
            {" "}<Link href="/#records" className="text-primary underline">Inspect the current testnet records</Link>.
          </aside>
          <Markdown>{before}</Markdown>
          {run ? <AdversarialRun run={run} /> : (
            <p>The original Orakel example is unavailable here. <Link href="/#records" className="text-primary underline">View the Valantyr archive</Link>.</p>
          )}
          {after ? <Markdown>{after}</Markdown> : null}
        </article>
      </div>
    </div>
  );
}
