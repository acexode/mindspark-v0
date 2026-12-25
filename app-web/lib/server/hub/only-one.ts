import { createHash } from "node:crypto";
import net from "node:net";
import path from "node:path";

/**
 * One program at a time on a school's database. PGlite has no lock of its own, and two programs writing to one folder ruin
 * it. A named pipe is the lock: Windows lets go of it by itself when a program ends, however it ends, so there is never a
 * stale lock file to delete. On other systems (development only) nothing is checked.
 */
export async function takeFolder(dir: string): Promise<{ taken: true; release: () => Promise<void> } | { taken: false }> {
  if (process.platform !== "win32") return { taken: true, release: async () => undefined };
  const name = createHash("sha256").update(path.resolve(dir).toLowerCase()).digest("hex").slice(0, 24);
  const server = net.createServer((socket) => socket.destroy());
  return new Promise((resolve, reject) => {
    server.once("error", (error: NodeJS.ErrnoException) => (error.code === "EADDRINUSE" || error.code === "EACCES" ? resolve({ taken: false }) : reject(error)));
    server.listen(`\\\\.\\pipe\\mindspark-${name}`, () => {
      server.unref();
      resolve({ taken: true, release: () => new Promise((done) => server.close(() => done())) });
    });
  });
}
