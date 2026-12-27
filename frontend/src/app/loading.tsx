import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <section className="mx-auto max-w-[1320px] px-4 py-8 sm:px-8" aria-label="Loading page" role="status">
      <Skeleton className="mb-6 h-8 w-52" />
      <Skeleton className="mb-6 h-11 w-full" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map(i => <Skeleton key={i} className="h-64 rounded-lg"/>)}
      </div>
    </section>
  );
}
