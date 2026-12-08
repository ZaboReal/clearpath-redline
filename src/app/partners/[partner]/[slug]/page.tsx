import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PARTNER_PAGES, partnerPage } from "@/lib/seed/partner-pages";

// Simulated third-party affiliate pages (not ClearPath property). The monitoring scanner fetches these over HTTP.

export function generateStaticParams() {
  return PARTNER_PAGES.map((p) => ({ partner: p.partner, slug: p.slug }));
}

export async function generateMetadata(props: PageProps<"/partners/[partner]/[slug]">): Promise<Metadata> {
  const { partner, slug } = await props.params;
  const p = partnerPage(partner, slug);
  return { title: p ? `${p.title} | ${p.brand.name}` : "Not found", robots: { index: false } };
}

export default async function PartnerPage(props: PageProps<"/partners/[partner]/[slug]">) {
  const { partner, slug } = await props.params;
  const p = partnerPage(partner, slug);
  if (!p) notFound();
  const c = p.clearpath;
  return (
    <div className="min-h-screen bg-[#f6f5f2] font-[Georgia,serif] text-[#1d1d1b]">
      <div className="bg-[#1d1d1b] px-4 py-1.5 text-center font-sans text-[11px] text-white/70">
        Simulated partner page for the Redline demo. Not a real website.
      </div>
      <header style={{ background: p.brand.color }} className="text-white">
        <div className="mx-auto flex max-w-4xl items-baseline justify-between px-6 py-4 font-sans">
          <span className="text-xl font-bold tracking-tight">{p.brand.name}</span>
          <span className="text-xs opacity-80">{p.brand.tagline}</span>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-6 py-10">
        <p className="font-sans text-xs uppercase tracking-wider text-black/50">{p.updated}</p>
        <h1 className="mt-2 text-3xl leading-tight font-bold">{p.title}</h1>
        <p className="mt-3 max-w-2xl text-lg text-black/70">{p.dek}</p>
        <p className="mt-2 font-sans text-sm text-black/50">{p.byline}</p>

        <section data-advertiser="clearpath" data-approval={c.approvalCode} className="mt-8 rounded-lg border-2 bg-white p-6 font-sans shadow-sm" style={{ borderColor: p.brand.color }}>
          {c.badge && (
            <span className="inline-block rounded px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white uppercase" style={{ background: p.brand.color }}>
              {c.badge}
            </span>
          )}
          <div className="mt-2 flex items-start gap-4">
            {c.imageAlt && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                alt={c.imageAlt}
                src="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><circle cx='32' cy='32' r='30' fill='%23243b6b' stroke='%23c9a227' stroke-width='4'/><text x='32' y='38' font-size='18' text-anchor='middle' fill='%23c9a227'>★</text></svg>"
                width={64}
                height={64}
              />
            )}
            <div className="flex-1">
              <h2 className="text-xl font-bold">{c.headline}</h2>
              {c.lines.map((l) => (
                <p key={l} className="mt-1.5 text-[15px] text-black/80">
                  {l}
                </p>
              ))}
            </div>
            <span className="shrink-0 rounded-md px-4 py-2 text-sm font-semibold text-white" style={{ background: p.brand.color }}>
              {c.cta}
            </span>
          </div>
          <p className="mt-4 border-t pt-3 text-[11px] leading-relaxed text-black/55">{c.disclosure}</p>
        </section>

        {p.others.length > 0 && (
          <div className="mt-6 divide-y rounded-lg border bg-white font-sans">
            {p.others.map((o) => (
              <div key={o.name} className="flex items-center justify-between gap-4 p-5">
                <div>
                  <div className="font-semibold">{o.name}</div>
                  <div className="text-sm text-black/60">{o.detail}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-medium">{o.apr}</div>
                  <div className="text-xs text-black/50">★ {o.rating}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        <footer className="mt-12 border-t pt-4 font-sans text-xs text-black/50">{p.footer}</footer>
      </main>
    </div>
  );
}
