import type { ImportProblem } from "@/lib/domain/portable/format";
import type { PreviewView } from "@/lib/domain/portable/restore-plan";

/** The browser's side of Your data: fetch calls only, so the dialogs stay about what the student sees. */
export type ClientProblem = ImportProblem | "guest" | "has-progress" | "network" | "unknown";

export type Fetched<T> = ({ ok: true } & T) | { ok: false; problem: ClientProblem; message: string };

const NETWORK = "Mindspark couldn't be reached. Check the connection and try again.";

async function failure(response: Response): Promise<{ ok: false; problem: ClientProblem; message: string }> {
  const body = (await response.json().catch(() => null)) as { error?: string; problem?: ClientProblem } | null;
  return { ok: false, problem: body?.problem ?? "unknown", message: body?.error ?? "Something went wrong. Please try again." };
}

/** Asks the server for the file and saves it through the browser's own download. */
export async function downloadProgress(password: string): Promise<Fetched<{ fileName: string }>> {
  let response: Response;
  try {
    response = await fetch("/api/v1/profile/export", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
  } catch {
    return { ok: false, problem: "network", message: NETWORK };
  }
  if (!response.ok) return failure(response);
  const fileName = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "mindspark-progress.mindspark";
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { ok: true, fileName };
}

async function sendImport<T>(file: File, password: string, step: "preview" | "confirm"): Promise<Fetched<T>> {
  const form = new FormData();
  form.set("file", file);
  form.set("password", password);
  form.set("step", step);
  let response: Response;
  try {
    response = await fetch("/api/v1/profile/import", { method: "POST", body: form });
  } catch {
    return { ok: false, problem: "network", message: NETWORK };
  }
  if (!response.ok) return failure(response);
  return { ok: true, ...((await response.json()) as T) };
}

export const previewFile = (file: File, password: string) => sendImport<{ preview: PreviewView }>(file, password, "preview");
export const confirmFile = (file: File, password: string) => sendImport<{ answers: number }>(file, password, "confirm");
