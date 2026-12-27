import Link from "next/link";
import { archive } from "@/lib/archive.server";
import { CONTRACT_ID, NETWORK } from "@/lib/networks";
import { RecordExplorer } from "@/components/landing/RecordExplorer";

export default function Home() {
  const archived = archive();
  return (
    <>
      <RecordExplorer records={archived} marketLinks={NETWORK === "testnet" && CONTRACT_ID === archived[0].contract} />
      <section className="mx-auto grid max-w-[1320px] items-start gap-6 px-5 py-12 sm:px-10 lg:grid-cols-[1fr_1.25fr]">
        <h2 className="text-3xl font-semibold tracking-tight">Who decides the outcome?</h2>
        <div className="max-w-[65ch] space-y-4 text-[17px] leading-relaxed text-secondary-fg">
          <p>The keeper posts a bond and a fingerprint of the evidence file. A watcher can challenge the proposal by matching the bond before the deadline. Otherwise anyone can finalize the result.</p>
          <p>Two signatures authorized the disputed decision in this test. One operator held all three test keys. The file fingerprint proves which bytes were submitted. Checking the original price still requires an independent oracle reading.</p>
          <Link className="font-semibold text-primary hover:underline" href="/guide">Explore the market guide</Link>
        </div>
      </section>
    </>
  );
}
