import {
  ArrowsLeftRight,
  Brain,
  ChartLineUp,
  ChatTeardropText,
  CheckSquareOffset,
  Detective,
  Lightbulb,
  MapPin,
  Note,
  PenNib,
  Scroll,
  Sparkle,
  Stamp,
  Timer,
  TreeStructure,
} from "@phosphor-icons/react/dist/ssr";
import type { IconProps } from "@phosphor-icons/react";
import type { ComponentType } from "react";

/** Skill definitions name a Phosphor icon as a string (lib/domain stays framework-free); this resolves it. */
const SKILL_ICONS: Record<string, ComponentType<IconProps>> = {
  ArrowsLeftRight,
  Brain,
  ChartLineUp,
  ChatTeardropText,
  CheckSquareOffset,
  Detective,
  Lightbulb,
  MapPin,
  Note,
  PenNib,
  Scroll,
  Stamp,
  Timer,
  TreeStructure,
};

export function hasSkillIcon(name: string): boolean {
  return name in SKILL_ICONS;
}

export function SkillIcon({ name, ...props }: { name: string } & IconProps) {
  const Icon = SKILL_ICONS[name] ?? Sparkle;
  return <Icon aria-hidden {...props} />;
}
