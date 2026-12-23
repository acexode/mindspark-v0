"use client";

import { ArrowsIn, ArrowsOut, List, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { converterOf } from "@/lib/domain/calculator/convert";
import { modeOf, type ModeId } from "@/lib/domain/calculator/modes";
import { closeCalculator, setDesk, useDesk } from "../store";
import { useDrag } from "../use-drag";
import { useKeyboard } from "../use-keyboard";
import { BasesMode } from "./bases-mode";
import { ConvertMode } from "./convert-mode";
import { CurrencyMode } from "./currency-mode";
import { DatesMode } from "./dates-mode";
import { GraphMode } from "./graph-mode";
import { ModeMenu } from "./mode-menu";
import { StatisticsMode } from "./statistics-mode";
import { SumMode } from "./sum-mode";

function Body({ mode }: { mode: ModeId }) {
  const converter = converterOf(mode);
  if (converter) return <ConvertMode key={mode} converter={converter} />;
  if (mode === "graph") return <GraphMode />;
  if (mode === "bases") return <BasesMode />;
  if (mode === "statistics") return <StatisticsMode />;
  if (mode === "dates") return <DatesMode />;
  if (mode === "currency") return <CurrencyMode />;
  return <SumMode scientific={mode !== "standard"} />;
}

/** The calculator on the page: its top bar, the menu of modes, and the mode on show. */
export default function CalculatorPanel() {
  const { mode, exam, full } = useDesk();
  const panel = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState(false);
  const { at, onPointerDown } = useDrag(panel);
  const closeMenu = () => {
    setMenu(false);
    panel.current?.focus({ preventScroll: true });
  };
  useKeyboard(panel, () => (menu ? closeMenu() : full ? setDesk({ full: false }) : closeCalculator()));

  useEffect(() => {
    const before = document.activeElement;
    const box = panel.current;
    box?.focus({ preventScroll: true });
    return () => {
      delete document.documentElement.dataset.calc;
      // Back to the button that opened it, unless the student has already gone somewhere else.
      if (before instanceof HTMLElement && (document.activeElement === document.body || box?.contains(document.activeElement))) before.focus({ preventScroll: true });
    };
  }, []);
  // The page makes room for it, until it is moved: then it floats where it was put.
  useEffect(() => {
    document.documentElement.dataset.calc = at ? "loose" : "docked";
  }, [at]);

  return (
    <aside ref={panel} className="cal" data-full={full || undefined} aria-label="Calculator" tabIndex={-1} style={at && !full ? { left: at.x, top: at.y, right: "auto", bottom: "auto" } : undefined}>
      <header className="cal-head" onPointerDown={full ? undefined : onPointerDown}>
        <button type="button" className="cal-icon" aria-label="Change the mode" title="Change the mode" aria-expanded={menu} aria-controls="cal-menu" onClick={() => (menu ? closeMenu() : setMenu(true))}>
          <List size={20} aria-hidden />
        </button>
        <h2>{modeOf(mode).name}</h2>
        <button type="button" className="cal-icon cal-size" aria-label={full ? "Make it small again" : "Fill the screen"} title={full ? "Make it small again (Esc)" : "Fill the screen"} onClick={() => setDesk({ full: !full })}>
          {full ? <ArrowsIn size={18} aria-hidden /> : <ArrowsOut size={18} aria-hidden />}
        </button>
        <button type="button" className="cal-icon" aria-label="Put the calculator away" title="Put away" onClick={closeCalculator}>
          <X size={18} aria-hidden />
        </button>
      </header>
      <Body mode={mode} />
      {menu && (
        <ModeMenu
          mode={mode}
          exam={exam}
          onClose={closeMenu}
          onPick={(id) => {
            setDesk({ mode: id, fresh: true });
            closeMenu();
          }}
        />
      )}
    </aside>
  );
}
