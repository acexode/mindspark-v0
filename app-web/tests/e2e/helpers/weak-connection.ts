import http from "node:http";
import type { Socket } from "node:net";

/**
 * A stand-in for the road to our server, which a test can cut or slow down. Playwright's own offline switch does not
 * reach a service worker's requests, so the connection is really closed.
 */
export class WeakConnection {
  /** Added to every reply, in milliseconds. */
  delay = 0;
  /** Changes a reply on the way: a new build's worker, a file that will not come. */
  change: (path: string, body: Buffer) => { status: number; body: Buffer } | null = () => null;
  readonly asked: string[] = [];

  private server: http.Server | null = null;
  private readonly sockets = new Set<Socket>();

  constructor(
    private readonly target: URL,
    private readonly port: number,
  ) {}

  get origin(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  async open(): Promise<void> {
    const server = http.createServer((request, response) => this.pass(request, response));
    server.on("connection", (socket) => {
      this.sockets.add(socket);
      socket.on("close", () => this.sockets.delete(socket));
    });
    await new Promise<void>((resolve) => server.listen(this.port, "127.0.0.1", resolve));
    this.server = server;
  }

  /** Nothing answers at this address any more, and what was on its way is lost. */
  async cut(): Promise<void> {
    const { server } = this;
    if (!server) return;
    this.server = null;
    const closed = new Promise((resolve) => server.close(resolve));
    for (const socket of this.sockets) socket.destroy();
    await closed;
  }

  private pass(request: http.IncomingMessage, response: http.ServerResponse): void {
    const path = request.url ?? "/";
    this.asked.push(`${request.method} ${path}`);
    // The host stays the one the browser asked for: the app checks that a form came from its own pages.
    const onward = http.request({ host: this.target.hostname, port: this.target.port, method: request.method, path, headers: { ...request.headers, "accept-encoding": "identity" } }, (reply) => {
      const parts: Buffer[] = [];
      reply.on("data", (part: Buffer) => parts.push(part));
      reply.on("end", () =>
        setTimeout(() => {
          const body = Buffer.concat(parts);
          const changed = this.change(path, body);
          const headers = { ...reply.headers };
          if (changed) for (const name of ["content-length", "content-encoding", "transfer-encoding"]) delete headers[name];
          response.writeHead(changed?.status ?? reply.statusCode ?? 502, headers);
          response.end(changed?.body ?? body);
        }, this.delay),
      );
    });
    onward.on("error", () => response.destroy());
    request.pipe(onward);
  }
}
