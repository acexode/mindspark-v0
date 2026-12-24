import type { Token } from "./latex-tokens";

/** Walks through the tokens of a formula: groups, arguments and the marks above and below. What each token says is left to `item`. */
export abstract class TokenStream {
  protected pos = 0;
  /** How deep in groups and brackets we are. */
  protected level = 0;
  constructor(protected readonly tokens: Token[]) {}

  protected abstract item(before: string[]): string[];

  /** Reads until the end of input, an unmatched `}`, or a token `stop` picks out. */
  sequence(stop?: (token: Token) => boolean): string[] {
    const words: string[] = [];
    this.level++;
    while (this.pos < this.tokens.length && this.tokens[this.pos]!.kind !== "close" && !stop?.(this.tokens[this.pos]!)) {
      words.push(...this.item(words));
    }
    this.level--;
    return words;
  }

  /** One argument: a `{…}` group or a single token. */
  protected argument(): string[] {
    const token = this.tokens[this.pos];
    if (!token) return [];
    if (token.kind !== "open") return this.item([]);
    this.pos++;
    const words = this.sequence();
    this.pos++; // the closing brace
    return words;
  }

  protected optionalArgument(): string[] {
    if (!this.nextIs("[")) return [];
    this.pos++;
    const words = this.sequence((t) => t.kind === "char" && t.value === "]");
    this.pos++;
    return words;
  }

  protected nextIs(value: string, ahead = 0): boolean {
    const t = this.tokens[this.pos + ahead];
    return t?.kind === "char" && t.value === value;
  }

  protected script(mark: "^" | "_"): string[] | null {
    if (!this.nextIs(mark)) return null;
    this.pos++;
    return this.argument();
  }

  /** Both scripts, in whichever order they were written. */
  protected limits(): { low: string[] | null; high: string[] | null } {
    let low = this.script("_");
    const high = this.script("^");
    low ??= this.script("_");
    return { low, high };
  }
}
