import { Plus, X } from "@phosphor-icons/react";

/** The two small buttons every list of lines has. */
export function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn btn--ghost btn--icon res-x" aria-label={label} onClick={onClick}>
      <X size={16} weight="bold" aria-hidden />
    </button>
  );
}
export function Add({ children, off, onClick }: { children: string; off: boolean; onClick: () => void }) {
  return (
    <button type="button" className="btn btn--ghost btn--sm res-add" disabled={off} onClick={onClick}>
      <Plus size={14} weight="bold" aria-hidden /> {children}
    </button>
  );
}
