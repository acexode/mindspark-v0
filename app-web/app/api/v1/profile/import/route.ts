import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { MAX_FILE_BYTES } from "@/lib/domain/portable/format";
import { confirmImport, previewImport } from "@/lib/server/portable/service";

const fail = (message: string, status: number, problem?: string) => NextResponse.json({ error: message, problem }, { status });

/** A page on another site must not be able to post a file into a student's account (the cookie is also SameSite=Lax). */
function crossSite(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== request.headers.get("host");
  } catch {
    return true;
  }
}

/**
 * Bring progress from another device. Two steps with the same multipart body (`file`, optional `password`):
 * `step=preview` reads the file and says what would come in, `step=confirm` brings it in. Nothing is kept between
 * the two, so the browser sends the file again.
 */
export async function POST(request: NextRequest) {
  if (crossSite(request)) return fail("That request came from another site.", 403);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_FILE_BYTES + 64 * 1024) return fail("That file is too big to be a Mindspark progress file.", 413, "too-big");
  if (!request.headers.get("content-type")?.includes("multipart/form-data")) return fail("Choose a file first.", 400);

  const form = await request.formData();
  const file = form.get("file");
  const password = form.get("password");
  if (!(file instanceof File)) return fail("Choose a file first.", 400);
  if (file.size > MAX_FILE_BYTES) return fail("That file is too big to be a Mindspark progress file.", 413, "too-big");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pass = typeof password === "string" && password !== "" ? password : undefined;

  if (form.get("step") !== "confirm") {
    const preview = await previewImport(bytes, pass);
    return preview.ok ? NextResponse.json(preview) : fail(preview.message, preview.status, preview.problem);
  }
  const outcome = await confirmImport(bytes, pass);
  if (!outcome.ok) return fail(outcome.message, outcome.status, outcome.problem);
  // Every page reads the profile (and the layout applies its reading settings), so all of them change.
  revalidatePath("/", "layout");
  return NextResponse.json(outcome);
}
