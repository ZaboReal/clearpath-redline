import { scanUrl } from "@/lib/scan";
import type { ProductId } from "@/lib/types";

export const maxDuration = 30;

const PRODUCTS: ProductId[] = ["personal_loan", "credit_card", "secured_card", "mortgage_prequal"];

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { url?: string; product?: ProductId; approvedText?: string; approvedCode?: string } | null;
  if (!body?.url || !body.product || !PRODUCTS.includes(body.product)) {
    return Response.json({ ok: false, error: "url and product are required" }, { status: 400 });
  }
  const origin = new URL(request.url).origin;
  const result = await scanUrl({ url: body.url, origin, product: body.product, approvedText: body.approvedText?.slice(0, 20_000), approvedCode: body.approvedCode });
  return Response.json(result);
}
