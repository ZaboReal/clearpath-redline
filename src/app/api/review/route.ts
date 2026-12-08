import { runAiReview, type AiRequest } from "@/lib/ai/review";

export const maxDuration = 120;

export async function POST(request: Request) {
  let body: AiRequest;
  try {
    body = (await request.json()) as AiRequest;
  } catch {
    return Response.json({ status: "error", error: "Invalid JSON" }, { status: 400 });
  }
  if (!body?.fields?.length || !body.product || !body.channel) {
    return Response.json({ status: "error", error: "product, channel and fields are required" }, { status: 400 });
  }
  const totalChars = body.fields.reduce((n, f) => n + (f.text?.length ?? 0), 0);
  if (totalChars > 40_000) return Response.json({ status: "error", error: "Asset too large for review (40k chars max)." }, { status: 413 });
  const result = await runAiReview(body, request.headers.get("x-vercel-oidc-token"));
  return Response.json(result, { status: result.status === "unavailable" ? 503 : 200 });
}

export async function GET() {
  const configured = Boolean(process.env.ANTHROPIC_API_KEY || process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL);
  return Response.json({ configured, provider: process.env.ANTHROPIC_API_KEY ? "anthropic" : configured ? "vercel-ai-gateway" : null });
}
