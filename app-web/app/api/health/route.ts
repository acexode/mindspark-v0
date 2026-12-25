import { NextResponse } from "next/server";
import { appVersion } from "@/lib/server/version";

export const dynamic = "force-dynamic";

/** Asked by the launcher and the set-up (windows/) to see that this version is the one answering. Nothing private. */
export async function GET() {
  return NextResponse.json({
    status: "ok",
    ...appVersion(),
    database: Boolean(process.env.DATABASE_URL),
    store: process.env.MINDSPARK_STORE === "db" ? "db" : "file",
    ai: Boolean(process.env.OPENAI_API_KEY),
  });
}
