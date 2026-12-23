/**
 * A lesson text block cut at its blank lines, as the page and the reader both show it. Blank lines inside a fenced code
 * block (``` … ```) belong to the code and do not cut it.
 */
export function markdownChunks(markdown: string): string[] {
  const held = markdown.replace(/```[\s\S]*?```/g, (code) => code.replace(/\n/g, "\u0002"));
  return held.split(/\n{2,}/).map((chunk) => chunk.replace(/\u0002/g, "\n"));
}
