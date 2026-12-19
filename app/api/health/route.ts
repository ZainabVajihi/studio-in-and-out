import { contentHealth } from "@/lib/content";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await contentHealth(), { headers: { "Cache-Control": "no-store" } });
}
