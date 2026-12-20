"use client";

import type { ReactNode } from "react";
import { GridFour, Rows, Square, TextAa } from "@phosphor-icons/react";
import { Segmented } from "./segmented";
import { useStoredChoice } from "./use-stored-choice";

const PAPERS = ["ruled", "squared", "plain"] as const;
const FONTS = ["hand", "clear"] as const;
type Paper = (typeof PAPERS)[number];

/** Paper style and a clear-font switch for the handwritten notes. The sheet itself is rendered on the server. */
export function NotesControls({ children }: { children: ReactNode }) {
  const [paper, setPaper] = useStoredChoice<Paper>("ms.skills.paper", PAPERS, "ruled");
  const [font, setFont] = useStoredChoice("ms.skills.font", FONTS, "hand");

  return (
    <div className="ns-frame" data-paper={paper} data-font={font}>
      <div className="sk-toolbar no-print">
        <Segmented
          label="Paper"
          value={paper}
          onChange={setPaper}
          options={[
            { value: "ruled", label: "Ruled", icon: <Rows size={16} aria-hidden /> },
            { value: "squared", label: "Squared", icon: <GridFour size={16} aria-hidden /> },
            { value: "plain", label: "Plain", icon: <Square size={16} aria-hidden /> },
          ]}
        />
        <button
          type="button"
          className="sk-switch"
          role="switch"
          aria-checked={font === "clear"}
          onClick={() => setFont(font === "clear" ? "hand" : "clear")}
        >
          <TextAa size={18} aria-hidden />
          <span>Clear font</span>
          <span className="sk-switch__track" aria-hidden>
            <span className="sk-switch__thumb" />
          </span>
        </button>
      </div>
      {children}
    </div>
  );
}
