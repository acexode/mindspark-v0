import { NextResponse } from "next/server";

/**
 * Deliberately empty. Sign-in is checked on the server where it matters (lib/server/auth, called by the profile store
 * and the access checks), not here: middleware runs on the edge runtime, which cannot open PGlite.
 */
export function middleware() {
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons|manifest.webmanifest|sw.js|offline-worker.js|offline$).*)"],
};
