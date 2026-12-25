import type { NextRequest } from "next/server";
import { resolveSubjectSlug } from "@/lib/content/loader";
import type { PackListing } from "@/lib/domain/offline/types";
import { offlineAccess, refused } from "@/lib/server/offline/access";
import { listPacks } from "@/lib/server/offline/pack";
import { compactReply } from "@/lib/server/offline/reply";

/** The topics of one subject this student can save, and the version a saved copy is checked against. */
export async function GET(request: NextRequest) {
  const access = await offlineAccess("listing");
  if (!access.ok) return refused(access);
  const subject = resolveSubjectSlug(request.nextUrl.searchParams.get("subject") ?? "", access.profile.educationLevel);
  if (!subject) return Response.json({ reason: "missing" }, { status: 404 });
  const listing: PackListing = { owner: access.owner, packs: listPacks(subject.id, access.profile) };
  return compactReply(request, listing);
}
