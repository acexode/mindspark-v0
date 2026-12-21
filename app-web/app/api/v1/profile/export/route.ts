import { NextResponse, type NextRequest } from "next/server";
import { exportCurrentProfile } from "@/lib/server/portable/service";

/**
 * Download my progress: the whole profile as a `.mindspark` file. POST, so an optional password travels in the body
 * and never in a URL. Guests may download theirs too.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password : undefined;
  const outcome = await exportCurrentProfile(password);
  if (!outcome.ok) return NextResponse.json({ error: outcome.message }, { status: outcome.status });
  return new NextResponse(new Uint8Array(outcome.bytes), {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="${outcome.fileName}"`,
      "cache-control": "no-store",
    },
  });
}
