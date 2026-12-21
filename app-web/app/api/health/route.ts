import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    version: "0.2.0",
    database: Boolean(process.env.DATABASE_URL),
    store: process.env.MINDSPARK_STORE === "db" ? "db" : "file",
    ai: Boolean(process.env.OPENAI_API_KEY),
  });
}
