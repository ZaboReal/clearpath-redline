"use client";

import clsx from "clsx";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { CHANNELS, person, PRODUCTS } from "@/lib/catalog";
import { TIER_META } from "@/lib/routing";
import type { Channel, ProductId, RiskTier, Severity, SubmissionStatus } from "@/lib/types";

/** clsx, plus one merge rule: an explicit width (w-auto, w-64…) overrides the w-full baked into inputCls. */
export function cx(...args: Parameters<typeof clsx>) {
  const s = clsx(...args);
  return /(^|\s)w-(?!full\b)\S+/.test(s) ? s.replace(/(^|\s)w-full\b/, "$1").trim() : s;
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" | "good"; size?: "sm" | "md" }) {
  return (
    <button
      {...p}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45",
        size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[13px]",
        variant === "primary" && "bg-accent text-white hover:bg-accent-ink",
        variant === "secondary" && "border border-line-2 bg-surface text-ink hover:bg-sunken",
        variant === "ghost" && "text-ink-2 hover:bg-sunken hover:text-ink",
        variant === "danger" && "border border-blocker/40 bg-surface text-blocker-ink hover:bg-blocker-wash",
        variant === "good" && "bg-good text-white hover:bg-[#08691a]",
        className,
      )}
    />
  );
}

export function Card({ className, children, title, action, pad = true }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode; pad?: boolean }) {
  return (
    <section className={cx("rounded-lg border border-line bg-surface", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 className="text-[13px] font-semibold">{title}</h2>
          {action}
        </header>
      )}
      <div className={pad ? "p-4" : undefined}>{children}</div>
    </section>
  );
}

const SEV_STYLE: Record<Severity, string> = {
  blocker: "bg-blocker-wash text-blocker-ink",
  major: "bg-major-wash text-major-ink",
  minor: "bg-minor-wash text-minor-ink",
  advisory: "bg-advisory-wash text-advisory-ink",
};
const SEV_DOT: Record<Severity, string> = { blocker: "bg-blocker", major: "bg-major", minor: "bg-minor", advisory: "bg-advisory" };
const SEV_ICON: Record<Severity, string> = { blocker: "■", major: "▲", minor: "●", advisory: "○" };

export function SevBadge({ s, count }: { s: Severity; count?: number }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded px-1.5 py-px text-[11px] font-medium", SEV_STYLE[s])}>
      <span aria-hidden className="text-[8px] leading-none">{SEV_ICON[s]}</span>
      {count !== undefined ? `${count} ` : ""}
      {s}
    </span>
  );
}

export function SevDot({ s }: { s: Severity }) {
  return <span aria-label={s} className={cx("inline-block size-2 shrink-0 rounded-full", SEV_DOT[s])} />;
}

export function SevCounts({ c, compact }: { c: Record<Severity, number>; compact?: boolean }) {
  const order: Severity[] = ["blocker", "major", "minor", "advisory"];
  const shown = order.filter((s) => c[s] > 0);
  if (!shown.length) return <span className="text-[12px] text-good">clean</span>;
  return (
    <span className="inline-flex items-center gap-1">
      {shown.map((s) =>
        compact ? (
          <span key={s} title={`${c[s]} ${s}`} className={cx("inline-flex items-center gap-0.5 rounded px-1 text-[11px] font-medium tnum", SEV_STYLE[s])}>
            <span aria-hidden className="text-[7px]">{SEV_ICON[s]}</span>
            {c[s]}
          </span>
        ) : (
          <SevBadge key={s} s={s} count={c[s]} />
        ),
      )}
    </span>
  );
}

const STATUS: Record<SubmissionStatus, { label: string; cls: string }> = {
  in_review: { label: "In review", cls: "bg-accent-wash text-accent-ink" },
  changes_requested: { label: "Changes requested", cls: "bg-major-wash text-major-ink" },
  approved: { label: "Approved", cls: "bg-good-wash text-good" },
  approved_with_changes: { label: "Approved w/ changes", cls: "bg-good-wash text-good" },
  rejected: { label: "Rejected", cls: "bg-blocker-wash text-blocker-ink" },
  withdrawn: { label: "Withdrawn", cls: "bg-sunken text-ink-3" },
};

export function StatusBadge({ s }: { s: SubmissionStatus }) {
  return <span className={cx("inline-flex rounded px-1.5 py-px text-[11px] font-medium whitespace-nowrap", STATUS[s].cls)}>{STATUS[s].label}</span>;
}

export function TierBadge({ t, title }: { t: RiskTier; title?: string }) {
  const cls = t === "express" ? "border-good/40 text-good" : t === "enhanced" ? "border-ai/40 text-ai-ink" : "border-line-2 text-ink-2";
  return (
    <span title={title ?? TIER_META[t].desc} className={cx("inline-flex items-center gap-1 rounded border px-1.5 py-px text-[11px] font-medium whitespace-nowrap", cls)}>
      {t === "express" ? "⚡ " : t === "enhanced" ? "◆ " : ""}
      {TIER_META[t].label}
    </span>
  );
}

export function Avatar({ id, size = 20 }: { id?: string; size?: number }) {
  const p = person(id);
  if (!p) return <span className="inline-block rounded-full bg-sunken" style={{ width: size, height: size }} />;
  const hue = { compliance: "#dbe7f7", legal: "#ece6fb", marketing: "#f9e9de", partnerships: "#e0f1e8" }[p.team];
  return (
    <span
      title={`${p.name} · ${p.title}`}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-ink-2"
      style={{ width: size, height: size, fontSize: size * 0.42, background: hue }}
    >
      {p.initials}
    </span>
  );
}

export function PersonChip({ id }: { id?: string }) {
  const p = person(id);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Avatar id={id} size={18} />
      <span>{p?.name ?? "Unassigned"}</span>
    </span>
  );
}

export function ProductTag({ p }: { p: ProductId }) {
  return <span className="whitespace-nowrap text-ink-2">{PRODUCTS[p].short}</span>;
}

export function ChannelTag({ c }: { c: Channel }) {
  return <span className="inline-flex rounded bg-sunken px-1.5 py-px text-[11px] whitespace-nowrap text-ink-2">{CHANNELS[c].label}</span>;
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("font-mono text-[12px]", className)}>{children}</span>;
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: ReactNode }[] }) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-line px-2">
      {items.map((it) => (
        <button
          key={it.id}
          role="tab"
          aria-selected={value === it.id}
          onClick={() => onChange(it.id)}
          className={cx(
            "-mb-px border-b-2 px-2.5 py-2 text-[13px] font-medium",
            value === it.id ? "border-ink text-ink" : "border-transparent text-ink-3 hover:text-ink-2",
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line bg-surface px-6 py-4">
      <div>
        <h1 className="text-[18px] font-semibold tracking-tight">{title}</h1>
        {sub && <p className="mt-0.5 text-[13px] text-ink-3">{sub}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px] text-ink-3">{label}</div>
      <div className="mt-1 text-[22px] leading-none font-semibold tracking-tight">{value}</div>
      {sub && <div className={cx("mt-1.5 text-[12px]", tone === "good" ? "text-good" : tone === "bad" ? "text-blocker-ink" : "text-ink-3")}>{sub}</div>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-4 py-10 text-center text-[13px] text-ink-3">{children}</div>;
}

export function TextLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cx("text-accent-ink hover:underline", className)}>
      {children}
    </Link>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-baseline justify-between text-[12px] font-medium text-ink-2">
        {label}
        {hint && <span className="font-normal text-ink-3">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export const inputCls =
  "w-full rounded-md border border-line-2 bg-surface px-2.5 py-1.5 text-[13px] text-ink outline-none placeholder:text-ink-3 focus:border-accent focus:ring-2 focus:ring-accent/15";
