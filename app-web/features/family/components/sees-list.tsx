import { Check } from "@phosphor-icons/react/dist/ssr";
import { PARENT_NEVER_SEES, PARENT_SEES } from "@/lib/domain/family/sees";

export function SeesList({ title }: { title: string }) {
  return (
    <section className="fam-sees">
      <h2>{title}</h2>
      <ul>
        {PARENT_SEES.map((line) => (
          <li key={line}>
            <Check size={16} weight="bold" aria-hidden /> {line}
          </li>
        ))}
      </ul>
      <p>{PARENT_NEVER_SEES}</p>
    </section>
  );
}
