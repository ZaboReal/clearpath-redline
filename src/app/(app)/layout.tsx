import { Suspense } from "react";
import { Shell } from "@/components/shell";

function ShellFallback() {
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 h-screen w-[232px] shrink-0 border-r border-line bg-surface" />
      <main className="min-w-0 flex-1 p-8 text-[13px] text-ink-3">Loading workspace…</main>
    </div>
  );
}

// The workspace lives in the browser (localStorage), so the shell renders on the client.
// Suspense lets dynamic routes like /review/[id] prerender this fallback and stream the rest.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
