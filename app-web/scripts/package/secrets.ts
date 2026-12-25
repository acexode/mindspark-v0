import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Nothing secret may ever be in a package: it is copied from school to school on memory sticks. Looks at every file, by its
 * name and by what is inside it, and never says what it found, only where.
 */
const NAMES: ReadonlyArray<[RegExp, string]> = [
  [/^\.env(\.|$)/i, "a settings file"],
  [/^(secret-key|auth-secret)$/i, "a key of a server's"],
  [/^server-settings\.json$/i, "a server's settings"],
  [/^(accounts|tutor-keys)\.json$/i, "people's accounts"],
  [/^\.dev-data$/i, "people's work"],
  [/^PG_VERSION$/, "a database"],
  [/\.mscopy$/i, "a safety copy"],
  [/\.mindspark$/i, "a student's progress"],
  [/\.(pem|pfx|p12|key)$/i, "a certificate or key"],
  [/^\.git$/, "the source's history"],
];
const INSIDE: ReadonlyArray<[RegExp, string]> = [
  [/\bsk-(?:proj-|ant-|or-)?[A-Za-z0-9_-]{24,}/, "an online model's key"],
  [/\bnpg_[A-Za-z0-9]{12,}/, "a database password"],
  [/\bpostgres(?:ql)?:\/\/[^\s"'`:/${}<]+:[^\s"'`@${}<]{6,}@(?!localhost|127\.0\.0\.1|host\b)/, "a database address"],
  [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----\s*[A-Za-z0-9+/=]{40,}/, "a private key"],
  [/\bAKIA[0-9A-Z]{16}\b/, "a cloud key"],
];
const PIECE = 4 * 1024 * 1024;
const OVERLAP = 512;

export interface Found {
  file: string;
  what: string;
}

/** The values of a settings file, long enough to be a secret and to be looked for without false alarms. */
export function secretValues(settings: string): string[] {
  return settings
    .split(/\r?\n/)
    .map((line) => /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line))
    .filter((m) => m !== null && /KEY|SECRET|TOKEN|PASSWORD|URL|CONTACT/.test(m[1]!))
    .map((m) => m![2]!.replace(/^(["'])(.*)\1$/, "$2"))
    .filter((v) => v.length >= 12 && !/^https?:\/\/(localhost|127\.0\.0\.1|api\.openai\.com)/.test(v));
}

function whatIsIn(file: string, known: readonly string[]): string | null {
  const from = openSync(file, "r");
  try {
    const piece = Buffer.alloc(PIECE);
    for (let at = 0; ; at += PIECE - OVERLAP) {
      const got = readSync(from, piece, 0, PIECE, at);
      if (got === 0) return null;
      const text = piece.toString("latin1", 0, got);
      if (known.some((k) => text.includes(k))) return "a value from this computer's own settings";
      for (const [pattern, what] of INSIDE) if (pattern.test(text)) return what;
      if (got < PIECE) return null;
    }
  } finally {
    closeSync(from);
  }
}

/** `known`: values that must not be there. `skip`: files made by others, whose insides are not ours to judge (node.exe). */
export function findSecrets(dir: string, known: readonly string[] = [], skip: readonly string[] = []): Found[] {
  const found: Found[] = [];
  const walk = (at: string) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const file = path.join(at, entry.name);
      const relative = path.relative(dir, file);
      const named = NAMES.find(([pattern]) => pattern.test(entry.name));
      // Packages bring example certificates and the like of their own; what is in them is still read.
      if (named && !relative.split(path.sep).includes("node_modules")) found.push({ file: relative, what: named[1] });
      else if (entry.isSymbolicLink()) found.push({ file: relative, what: "a link to somewhere else" });
      else if (entry.isDirectory()) walk(file);
      else if (!skip.includes(relative) && statSync(file).size > 0) {
        const what = whatIsIn(file, known);
        if (what) found.push({ file: relative, what });
      }
    }
  };
  walk(dir);
  return found;
}

export const readSecretValues = (files: readonly string[]): string[] =>
  files.flatMap((file) => {
    try {
      return secretValues(readFileSync(file, "utf-8"));
    } catch {
      return [];
    }
  });
