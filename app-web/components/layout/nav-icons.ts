import {
  Backpack,
  Calculator,
  CalendarBlank,
  CalendarCheck,
  Certificate,
  ChartLineUp,
  ChartBar,
  ChatsCircle,
  Books,
  Flask,
  Exam,
  Gauge,
  GraduationCap,
  Mountains,
  Notebook,
  PencilRuler,
  PencilSimpleLine,
  Sword,
  Target,
  Toolbox,
  User,
  UsersThree,
  type Icon,
} from "@phosphor-icons/react";

/** Nav items name a Phosphor icon as a string (lib/domain stays framework-free); this resolves it. */
export const NAV_ICONS: Record<string, Icon> = {
  Backpack,
  Calculator,
  ChartLineUp,
  CalendarBlank,
  CalendarCheck,
  Books,
  Flask,
  PencilSimpleLine,
  Exam,
  ChatsCircle,
  ChartBar,
  User,
  Gauge,
  GraduationCap,
  Mountains,
  Notebook,
  PencilRuler,
  Target,
  Certificate,
  Toolbox,
  Sword,
  UsersThree,
};

export function navIcon(name: string): Icon {
  return NAV_ICONS[name] ?? CalendarBlank;
}

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
