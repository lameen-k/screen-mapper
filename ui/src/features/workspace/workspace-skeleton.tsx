import { Skeleton } from "@/components/ui/skeleton";

export function WorkspaceSkeleton() {
  return (
    <div className="flex h-full flex-col" role="status" aria-label="Loading project">
      <div className="flex h-12 items-center gap-3 border-b px-3">
        <Skeleton className="size-6" />
        <Skeleton className="h-5 w-32" />
        <Skeleton className="mx-auto h-7 w-56" />
        <Skeleton className="h-7 w-40" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="w-64 space-y-3 border-r p-4">
          {Array.from({ length: 12 }, (_, i) => (
            <Skeleton key={i} className="h-5" style={{ width: `${55 + ((i * 37) % 40)}%` }} />
          ))}
        </div>
        <div className="grid flex-1 grid-cols-5 place-content-center gap-8 bg-canvas p-16">
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="aspect-[9/19] rounded-2xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
