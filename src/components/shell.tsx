"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { PEOPLE, person } from "@/lib/catalog";
import { useNow } from "@/lib/hooks";
import { approvalState, slaState } from "@/lib/metrics";
import { useStore } from "@/lib/store";
import { Avatar, cx } from "./ui";

const NAV: { href: string; label: string; icon: string; key?: "queue" | "register" | "monitoring" }[] = [
  { href: "/", label: "Overview", icon: "◧" },
  { href: "/queue", label: "Review queue", icon: "☰", key: "queue" },
  { href: "/submit", label: "New submission", icon: "＋" },
  { href: "/register", label: "Approval register", icon: "✓" },
  { href: "/monitoring", label: "Partner monitoring", icon: "◎", key: "monitoring" },
  { href: "/library", label: "Library & rate sheet", icon: "❏" },
  { href: "/rules", label: "Rulebook", icon: "§" },
];

export function Shell({ children }: { children: ReactNode }) {
  const hydrated = useStore((s) => s.hydrated);
  useEffect(() => {
    Promise.resolve(useStore.persist.rehydrate()).then(() => useStore.getState().ensureSeed());
  }, []);
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="min-w-0 flex-1">{hydrated ? children : <Loading />}</main>
    </div>
  );
}

function Loading() {
  return <div className="p-8 text-[13px] text-ink-3">Loading workspace…</div>;
}

function Sidebar() {
  const path = usePathname();
  const hydrated = useStore((s) => s.hydrated);
  const subs = useStore((s) => s.submissions);
  const placements = useStore((s) => s.placements);
  const me = useStore((s) => s.me);
  const setMe = useStore((s) => s.setMe);
  const reset = useStore((s) => s.reset);
  const now = useNow();
  const meP = person(me);
  const isCompliance = meP?.team === "compliance" || meP?.team === "legal";

  const counts = {
    queue: isCompliance ? subs.filter((s) => s.status === "in_review").length : subs.filter((s) => s.submitterId === me && ["in_review", "changes_requested"].includes(s.status)).length,
    overdue: subs.filter((s) => s.status === "in_review" && slaState(s, now) === "overdue").length,
    register: subs.filter((s) => ["expiring", "expired"].includes(approvalState(s, now) ?? "")).length,
    monitoring: placements.filter((p) => p.lastScan && p.lastScan.findings.some((f) => f.severity === "blocker")).length,
  };

  return (
    <aside className="sticky top-0 flex h-screen w-[232px] shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex items-center gap-2 px-4 pt-4 pb-3">
        <span className="flex size-7 items-center justify-center rounded-md bg-ink text-[13px] font-bold text-white">R</span>
        <div className="leading-tight">
          <div className="text-[14px] font-semibold">Redline</div>
          <div className="text-[11px] text-ink-3">ClearPath Financial · Compliance</div>
        </div>
      </div>
      <nav className="flex-1 space-y-px px-2 pt-2">
        {NAV.map((n) => {
          const active = n.href === "/" ? path === "/" : path.startsWith(n.href) || (n.href === "/queue" && path.startsWith("/review"));
          const count = hydrated && n.key ? counts[n.key] : 0;
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cx(
                "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px]",
                active ? "bg-sunken font-medium text-ink" : "text-ink-2 hover:bg-sunken/70 hover:text-ink",
              )}
            >
              <span aria-hidden className="w-4 text-center text-[12px] text-ink-3">
                {n.icon}
              </span>
              <span className="flex-1">{n.label}</span>
              {count > 0 && (
                <span
                  className={cx(
                    "rounded px-1.5 text-[11px] font-medium tnum",
                    n.key === "queue" && counts.overdue > 0 ? "bg-blocker-wash text-blocker-ink" : n.key === "queue" ? "bg-sunken text-ink-2" : "bg-major-wash text-major-ink",
                  )}
                  title={n.key === "queue" && counts.overdue ? `${counts.overdue} past SLA` : undefined}
                >
                  {count}
                </span>
              )}
            </Link>
          );
        })}
        <div className="pt-4">
          <Link href="/about" className={cx("flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px]", path === "/about" ? "bg-sunken font-medium" : "text-ink-3 hover:bg-sunken/70 hover:text-ink")}>
            <span aria-hidden className="w-4 text-center text-[12px]">?</span>
            About this build
          </Link>
        </div>
      </nav>
      <div className="border-t border-line p-3">
        <label className="mb-1 block text-[11px] text-ink-3">Viewing as</label>
        <div className="flex items-center gap-2">
          <Avatar id={me} size={24} />
          <select
            value={me}
            onChange={(e) => setMe(e.target.value)}
            className="min-w-0 flex-1 rounded-md border border-line-2 bg-surface px-1.5 py-1 text-[12px]"
            aria-label="Switch persona"
          >
            {PEOPLE.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.title}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={() => {
            if (confirm("Reset all demo data? Your submissions and decisions in this browser will be cleared.")) reset();
          }}
          className="mt-2 text-[11px] text-ink-3 hover:text-ink-2 hover:underline"
        >
          Reset demo data
        </button>
      </div>
    </aside>
  );
}
