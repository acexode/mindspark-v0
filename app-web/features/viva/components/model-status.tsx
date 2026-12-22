import { CloudCheck, Cpu, WifiSlash } from "@phosphor-icons/react/dist/ssr";
import type { VivaEngine } from "@/lib/domain/viva/types";

const STATUS: Record<"online" | "local" | "none", { Icon: typeof Cpu; title: string; body: string }> = {
  online: { Icon: CloudCheck, title: "Full panel", body: "The online model runs your panel: questions from your own document and follow-ups on what you say." },
  local: {
    Icon: Cpu,
    title: "A simpler panel",
    body: "Only the model on this laptop is available, so the panel asks fewer follow-ups. Save an online key in your profile for the full panel.",
  },
  none: {
    Icon: WifiSlash,
    title: "No model right now",
    body: "A live panel needs a model. You can still set up a session and get a printable list of likely questions from your document.",
  },
};

/** Which panel the student will get today, said plainly before they start. */
export function ModelStatus({ engine }: { engine: VivaEngine | null }) {
  const { Icon, title, body } = STATUS[engine ?? "none"];
  return (
    <p className="viva-model" data-engine={engine ?? "none"}>
      <Icon size={20} weight="duotone" aria-hidden />
      <span>
        <strong>{title}.</strong> {body}
      </span>
    </p>
  );
}
