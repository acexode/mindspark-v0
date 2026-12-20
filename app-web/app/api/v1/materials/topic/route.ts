import { NextResponse, type NextRequest } from "next/server";
import { MAX_MATERIALS } from "@/lib/domain/materials/limits";
import { topicSpecSchema, topicTitle } from "@/lib/domain/materials/topic";
import { studentAudience, studyLabAccess } from "@/lib/server/materials/access";
import { createMaterial } from "@/lib/server/materials/store";

/** Creates an empty topic material. The guide and questions are written next, by the generate route, so the student can watch. */
export async function POST(request: NextRequest) {
  const access = await studyLabAccess();
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status });

  const parsed = topicSpecSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the topic and try again." }, { status: 400 });

  const spec = { ...parsed.data, audience: await studentAudience() };
  const created = await createMaterial(access.profileId, {
    title: topicTitle(spec.topic).slice(0, 120),
    source: "topic",
    text: "",
    totalChars: 0,
    usedChars: 0,
    truncated: false,
    topic: spec,
  });
  if (!created.ok) return NextResponse.json({ error: `You can keep up to ${MAX_MATERIALS} materials. Delete one to add another.` }, { status: 409 });
  return NextResponse.json({ id: created.material.id }, { status: 201 });
}
