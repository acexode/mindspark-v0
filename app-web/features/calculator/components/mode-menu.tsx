"use client";

import { Angle, Binary, CalendarBlank, Calculator, ChartBar, ChartLine, Clock, Coins, Cube, Flame, Flask, Gauge, GridFour, HardDrives, Lightning, PersonSimpleRun, Ruler, Scales, Thermometer, type Icon } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { CALCULATORS, CONVERTER_MODES, type Mode, type ModeId } from "@/lib/domain/calculator/modes";

const ICONS: Record<ModeId, Icon> = {
  standard: Calculator, scientific: Flask, graph: ChartLine, bases: Binary, statistics: ChartBar, dates: CalendarBlank,
  currency: Coins, length: Ruler, area: GridFour, volume: Cube, mass: Scales, temperature: Thermometer, time: Clock, speed: PersonSimpleRun, pressure: Gauge, energy: Flame, power: Lightning, angle: Angle, data: HardDrives,
};

interface ModeMenuProps {
  mode: ModeId;
  exam: boolean;
  onPick(id: ModeId): void;
  onClose(): void;
}
/** Everything the calculator can be, over the left of it. An exam paper lists only what the exam allows. */
export function ModeMenu({ mode, exam, onPick, onClose }: ModeMenuProps) {
  const now = useRef<HTMLButtonElement>(null);
  useEffect(() => now.current?.focus(), []);
  const row = (m: Mode) => {
    const Sign = ICONS[m.id];
    return (
      <li key={m.id}>
        <button ref={m.id === mode ? now : undefined} type="button" aria-current={m.id === mode || undefined} onClick={() => onPick(m.id)}>
          <Sign size={19} aria-hidden /> {m.name}
        </button>
      </li>
    );
  };
  return (
    <>
      <div className="cal-veil" onClick={onClose} />
      <nav id="cal-menu" className="cal-menu" aria-label="Calculator modes">
        <h3>Calculator</h3>
        <ul>{CALCULATORS.filter((m) => !exam || m.exam).map(row)}</ul>
        {exam ? (
          <p>On an exam paper you get what the exam hall allows. The rest is there when you practise.</p>
        ) : (
          <>
            <h3>Converter</h3>
            <ul>{CONVERTER_MODES.map(row)}</ul>
          </>
        )}
      </nav>
    </>
  );
}
