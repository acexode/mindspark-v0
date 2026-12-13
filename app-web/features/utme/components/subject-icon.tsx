import { Atom, BookOpen, Calculator, ChartLine, Flask, MathOperations, Plant, Scales, Storefront } from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";

const ICONS: Record<string, Icon> = { Atom, BookOpen, Calculator, ChartLine, Flask, MathOperations, Plant, Scales, Storefront };

/** Subject icons are named in subject.json; unknown names fall back to a book. */
export function SubjectIcon({ name, size = 20 }: { name: string; size?: number }) {
  const Glyph = ICONS[name] ?? BookOpen;
  return <Glyph size={size} weight="duotone" aria-hidden="true" />;
}
