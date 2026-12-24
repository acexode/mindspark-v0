import { NextResponse } from "next/server";
import { parentAccess } from "@/lib/server/adults/access";
import { mayCare } from "@/lib/server/family/care";
import { parentDownload } from "@/lib/server/family/export";

export const dynamic = "force-dynamic";

/** A child's record for their own parent, without the private parts (lib/server/family/export.ts). */
export async function GET(_request: Request, { params }: { params: Promise<{ childId: string }> }) {
  const access = await parentAccess((await params).childId);
  if (!access.ok || !mayCare(access)) return new NextResponse("That page can't be found.", { status: 404 });
  const file = await parentDownload(access.child);
  if (!file) return new NextResponse("Something couldn't be packed. Nothing was downloaded. Please try again later.", { status: 500 });
  return new NextResponse(new Uint8Array(file.bytes), {
    headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${file.fileName}"`, "cache-control": "no-store" },
  });
}
