// Business-hours math for SLAs. ClearPath compliance works 9:00–17:00 ET, Mon–Fri.
// For simplicity the demo treats the viewer's local clock as ET.

const OPEN = 9;
const CLOSE = 17;

function isBusinessDay(d: Date) {
  const day = d.getDay();
  return day !== 0 && day !== 6;
}

function normalize(d: Date): Date {
  const x = new Date(d);
  for (let guard = 0; guard < 14; guard++) {
    if (!isBusinessDay(x)) {
      x.setDate(x.getDate() + 1);
      x.setHours(OPEN, 0, 0, 0);
      continue;
    }
    if (x.getHours() < OPEN) {
      x.setHours(OPEN, 0, 0, 0);
      return x;
    }
    if (x.getHours() >= CLOSE) {
      x.setDate(x.getDate() + 1);
      x.setHours(OPEN, 0, 0, 0);
      continue;
    }
    return x;
  }
  return x;
}

export function addBusinessHours(from: Date, hours: number): Date {
  let x = normalize(from);
  let remaining = hours * 60;
  while (remaining > 0) {
    const endOfDay = new Date(x);
    endOfDay.setHours(CLOSE, 0, 0, 0);
    const avail = (endOfDay.getTime() - x.getTime()) / 60000;
    if (remaining <= avail) {
      return new Date(x.getTime() + remaining * 60000);
    }
    remaining -= avail;
    x = normalize(new Date(endOfDay.getTime() + 60000));
  }
  return x;
}

/** Business hours elapsed between two instants. */
export function businessHoursBetween(a: Date, b: Date): number {
  if (b <= a) return 0;
  let x = normalize(a);
  let total = 0;
  while (x < b) {
    const endOfDay = new Date(x);
    endOfDay.setHours(CLOSE, 0, 0, 0);
    const stop = b < endOfDay ? b : endOfDay;
    total += Math.max(0, (stop.getTime() - x.getTime()) / 3600000);
    x = normalize(new Date(endOfDay.getTime() + 60000));
  }
  return total;
}

export function fmtHours(h: number): string {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m`;
  if (h < 8) return `${h.toFixed(h < 3 ? 1 : 0)}h`;
  const days = h / 8;
  return `${days.toFixed(days < 10 ? 1 : 0)}d`;
}

export function relTime(iso: string, now = Date.now()): string {
  const diff = (now - new Date(iso).getTime()) / 1000;
  const fut = diff < 0;
  const s = Math.abs(diff);
  const v = s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)}m` : s < 86400 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86400)}d`;
  if (v === "just now") return v;
  return fut ? `in ${v}` : `${v} ago`;
}

export function fmtDate(iso: string, withTime = false) {
  // Date-only strings ("2026-12-01") parse as UTC midnight, which is the previous day in US time zones.
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00` : iso);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined,
    hour: withTime ? "numeric" : undefined,
    minute: withTime ? "2-digit" : undefined,
  });
}
