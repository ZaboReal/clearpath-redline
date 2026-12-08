"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { libraryItem } from "@/lib/library";
import { RULE_BY_ID, SEVERITY_ORDER } from "@/lib/rules/rulebook";
import type { Finding, FindingState, Severity } from "@/lib/types";
import { Button, cx, inputCls, SevBadge } from "./ui";

export function findingKey(f: Finding) {
  return `${f.ruleId}|${(f.quote ?? f.id.split(":").pop() ?? "").toLowerCase().trim()}`;
}

export function isLive(f: Finding) {
  return f.state === "open" || f.state === "required";
}

export function FindingCard({
  f,
  active,
  onSelect,
  canAct,
  onState,
  assessment,
  fieldLabel,
}: {
  f: Finding;
  active: boolean;
  onSelect: () => void;
  canAct: boolean;
  onState?: (state: FindingState, note?: string) => void;
  assessment?: { verdict: string; reason: string };
  fieldLabel?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [dismissing, setDismissing] = useState(false);
  const [reason, setReason] = useState("");
  const [copied, setCopied] = useState(false);
  const rule = RULE_BY_ID[f.ruleId];
  const lib = libraryItem(f.libraryRef);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);
  const muted = f.state === "dismissed" || f.state === "resolved";

  return (
    <div
      ref={ref}
      onClick={onSelect}
      className={cx(
        "cursor-pointer rounded-lg border bg-surface px-3 py-2.5 transition-shadow",
        active ? "border-ink shadow-[0_0_0_1px_var(--ink)]" : "border-line hover:border-line-2",
        muted && "opacity-60",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <SevBadge s={f.severity} />
            {f.source === "ai" ? (
              <span className="rounded bg-ai-wash px-1.5 py-px text-[11px] font-medium text-ai-ink" title="Found by the model; quote verified against the asset">
                AI{f.confidence !== undefined ? ` · ${Math.round(f.confidence * 100)}%` : ""}
              </span>
            ) : (
              <span className="rounded bg-sunken px-1.5 py-px text-[11px] text-ink-3" title="Deterministic rule">
                Rule
              </span>
            )}
            {f.state === "required" && <span className="rounded bg-ink px-1.5 py-px text-[11px] font-medium text-white">Required</span>}
            {f.state === "dismissed" && <span className="rounded bg-sunken px-1.5 py-px text-[11px] text-ink-3">Dismissed</span>}
            {assessment?.verdict === "likely_false_positive" && (
              <span className="rounded bg-ai-wash px-1.5 py-px text-[11px] text-ai-ink" title={assessment.reason}>
                AI: possible false positive
              </span>
            )}
          </div>
          <div className="mt-1.5 text-[13px] leading-snug font-semibold">{f.title}</div>
        </div>
      </div>
      {f.quote && (
        <div className="mt-1.5 rounded bg-sunken px-2 py-1 text-[12px] text-ink-2">
          {fieldLabel && <span className="mr-1 text-[10px] tracking-wide text-ink-3 uppercase">{fieldLabel}</span>}“{f.quote.length > 140 ? f.quote.slice(0, 138) + "…" : f.quote}”
        </div>
      )}
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">{f.message}</p>
      {(f.replacement || f.suggestion) && (
        <div className="mt-1.5 text-[12px] text-ink-2">
          {f.replacement && (
            <div>
              <span className="text-ink-3">Suggested: </span>
              <span className="rounded bg-good-wash px-1 text-good">{f.replacement}</span>
            </div>
          )}
          {f.suggestion && !f.replacement && <div className="text-ink-2">→ {f.suggestion}</div>}
        </div>
      )}
      {active && lib && (
        <div className="mt-2 rounded border border-line bg-plane p-2 text-[12px]" onClick={(e) => e.stopPropagation()}>
          <div className="mb-1 flex items-center justify-between">
            <span className="font-medium">
              Library: {lib.id} <span className="font-normal text-ink-3">· {lib.title}</span>
            </span>
            <button
              className="text-[11px] text-accent-ink hover:underline"
              onClick={() => {
                navigator.clipboard?.writeText(lib.text);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? "Copied" : "Copy text"}
            </button>
          </div>
          <div className="leading-relaxed text-ink-2">{lib.text}</div>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <Link href={`/rules#${f.ruleId}`} onClick={(e) => e.stopPropagation()} className="text-[11px] text-ink-3 hover:text-accent-ink hover:underline" title={rule?.requirement}>
          § {f.citation || rule?.citation}
          {rule?.precedents?.length ? ` · ${rule.precedents[0].name.replace(/^(FTC|CFPB) v\. /, "")} ${rule.precedents[0].year}` : ""}
        </Link>
        {canAct && onState && (
          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            {isLive(f) ? (
              <>
                <Button size="sm" variant={f.state === "required" ? "primary" : "secondary"} onClick={() => onState(f.state === "required" ? "open" : "required")}>
                  {f.state === "required" ? "✓ Required" : "Require"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDismissing((d) => !d)}>
                  Dismiss
                </Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => onState("open")}>
                Reopen
              </Button>
            )}
          </div>
        )}
      </div>
      {f.note && f.state === "dismissed" && <div className="mt-1 text-[11px] text-ink-3">Reason: {f.note}</div>}
      {dismissing && (
        <form
          className="mt-2 flex gap-1.5"
          onClick={(e) => e.stopPropagation()}
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason.trim()) return;
            onState?.("dismissed", reason.trim());
            setDismissing(false);
            setReason("");
          }}
        >
          <input autoFocus className={cx(inputCls, "py-1 text-[12px]")} placeholder="Reason (kept in the audit log)" value={reason} onChange={(e) => setReason(e.target.value)} list="dismiss-reasons" />
          <datalist id="dismiss-reasons">
            <option value="False positive: text doesn't say this" />
            <option value="Covered by disclosure in same view" />
            <option value="Substantiation on file" />
            <option value="Accepted risk, approved by Head of Compliance" />
          </datalist>
          <Button size="sm" type="submit" disabled={!reason.trim()}>
            Dismiss
          </Button>
        </form>
      )}
    </div>
  );
}

export function sortFindingsUi(fs: Finding[]) {
  const stateRank = (f: Finding) => (f.state === "required" ? 0 : f.state === "open" ? 1 : 2);
  return [...fs].sort((a, b) => stateRank(a) - stateRank(b) || SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export const SEVS: Severity[] = ["blocker", "major", "minor", "advisory"];
