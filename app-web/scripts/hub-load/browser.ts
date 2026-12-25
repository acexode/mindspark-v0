import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Clock } from "./clock";

/** The id each server action has in this build, by its name: the browser's own code holds both. */
export function actionIds(staticDir: string): Map<string, string> {
  const ids = new Map<string, string>();
  for (const entry of readdirSync(staticDir, { recursive: true, encoding: "utf-8" })) {
    if (!entry.endsWith(".js")) continue;
    const code = readFileSync(path.join(staticDir, entry), "utf-8");
    for (const m of code.matchAll(/createServerReference\)?\("([0-9a-f]{40,})",[^)]*?"(\w+)"\)/g)) ids.set(m[2]!, m[1]!);
  }
  return ids;
}

/** One student's phone: keeps its cookies and the files it has already downloaded, and asks for things as a browser does. */
export class Phone {
  private readonly cookies = new Map<string, string>();
  private readonly have = new Set<string>();

  constructor(
    private readonly base: string,
    private readonly actions: Map<string, string>,
    private readonly clock: Clock,
  ) {}

  private async ask(what: string, to: string, init: RequestInit = {}): Promise<{ status: number; text: string; location: string | null }> {
    const began = performance.now();
    try {
      const response = await fetch(new URL(to, this.base), {
        redirect: "manual",
        ...init,
        headers: { origin: this.base, cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "), ...(init.headers as Record<string, string> | undefined) },
        signal: AbortSignal.timeout(60_000),
      });
      const text = await response.text();
      this.clock.took(what, performance.now() - began, response.status < 400);
      for (const line of response.headers.getSetCookie()) {
        const [pair = ""] = line.split(";");
        const at = pair.indexOf("=");
        if (/max-age=0|expires=thu, 01 jan 1970/i.test(line) || at === pair.length - 1) this.cookies.delete(pair.slice(0, at));
        else this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
      }
      return { status: response.status, text, location: response.headers.get("location") ?? response.headers.get("x-action-redirect") };
    } catch (error) {
      this.clock.took(what, performance.now() - began, false);
      throw error;
    }
  }

  /** A page, and the scripts, styles and fonts it names that this phone doesn't have yet, six at a time. */
  async open(what: string, to: string): Promise<string> {
    const { status, text, location } = await this.ask(what, to);
    if (status !== 200) throw new Error(`${to} answered ${status}${location ? ` and sent us to ${location}` : ""}`);
    const files = [...new Set([...text.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]!))].filter((f) => !this.have.has(f));
    const next = async (): Promise<void> => {
      for (let file = files.pop(); file; file = files.pop()) {
        this.have.add(file);
        await this.ask("A file of the app", file.replaceAll("&amp;", "&"));
      }
    };
    await Promise.all(Array.from({ length: 6 }, next));
    return text;
  }

  /** Sends a page's form the way it goes when the page's scripts have not loaded yet, which needs nothing from the build. */
  async send(what: string, page: string, to: string, fields: Record<string, string>): Promise<string | null> {
    const body = new FormData();
    for (const m of page.matchAll(/<input type="hidden" name="(\$ACTION[^"]*)"(?: value="([^"]*)")?/g)) body.set(m[1]!, (m[2] ?? "").replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
    for (const [name, value] of Object.entries(fields)) body.set(name, value);
    const { status, location } = await this.ask(what, to, { method: "POST", body });
    if (status !== 303 && status !== 200) throw new Error(`${what} answered ${status}`);
    return location;
  }

  async call(what: string, action: string, from: string, args: unknown[]): Promise<string> {
    const id = this.actions.get(action);
    if (!id) throw new Error(`This build has no action called ${action}.`);
    const { status, text } = await this.ask(what, from, { method: "POST", headers: { "next-action": id, accept: "text/x-component", "content-type": "text/plain;charset=UTF-8" }, body: JSON.stringify(args) });
    if (status !== 200 && status !== 303) throw new Error(`${action} answered ${status}`);
    return text;
  }
}
