import Link from "next/link";
import { CaretRight } from "@phosphor-icons/react";
import { isActivePath, isGroup, type NavEntry, type NavItem } from "@/lib/domain/student/navigation";
import { navIcon } from "./nav-icons";

interface Props {
  entries: NavEntry[];
  pathname: string;
  openGroup: string | null;
  onToggle: (groupId: string) => void;
  /** Keeps the ids of the sidebar's groups apart from the phone menu's. */
  idPrefix: string;
}

function NavLink({ item, pathname, size }: { item: NavItem; pathname: string; size: number }) {
  const Icon = navIcon(item.icon);
  return (
    <Link href={item.href} className="nav__item" aria-current={isActivePath(pathname, item.href) ? "page" : undefined} title={item.label}>
      <Icon size={size} aria-hidden />
      <span className="nav__label">{item.label}</span>
    </Link>
  );
}

/** The navigation, one group open at a time. Shared by the sidebar and the phone's menu sheet. */
export function NavList({ entries, pathname, openGroup, onToggle, idPrefix }: Props) {
  return entries.map((entry) => {
    if (!isGroup(entry)) return <NavLink key={entry.href} item={entry} pathname={pathname} size={24} />;
    const Icon = navIcon(entry.icon);
    const open = openGroup === entry.id;
    const current = entry.items.some((item) => isActivePath(pathname, item.href));
    const listId = `${idPrefix}-nav-${entry.id}`;
    return (
      <div key={entry.id} className="nav__group">
        <button type="button" className="nav__item nav__toggle" aria-expanded={open} aria-controls={listId} data-current={current || undefined} title={entry.label} onClick={() => onToggle(entry.id)}>
          <Icon size={24} aria-hidden />
          <span className="nav__label">{entry.label}</span>
          <CaretRight className="nav__caret" size={14} weight="bold" aria-hidden />
        </button>
        <ul id={listId} className="nav__sub" hidden={!open}>
          {entry.items.map((item) => (
            <li key={item.href}>
              <NavLink item={item} pathname={pathname} size={18} />
            </li>
          ))}
        </ul>
      </div>
    );
  });
}
