import { contarPendencias } from "@/lib/domain/pendencias";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ count: await contarPendencias() });
}
