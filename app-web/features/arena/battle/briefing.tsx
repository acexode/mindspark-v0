import { useEffect, useRef, type ReactNode } from "react";
import { CloudLightning, Lightning, ShieldCheck, UsersThree } from "@phosphor-icons/react";
import type { BattleSetup } from "./types";

/** The opening: what has happened to the city, how the match works in three lines, and one button. */
export function Briefing({ setup, onStart }: { setup: BattleSetup; onStart: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  const { city, mode, total, subjectName, topicName } = setup;
  const title = mode === "duel" ? `Blackout has reached ${city.name}` : mode === "versus" ? `One city, two players` : `${city.name} is dark`;
  const lines: Array<[ReactNode, ReactNode]> =
    mode === "duel"
      ? [
          [<Lightning key="i" size={20} weight="fill" />, <>A right answer lights a block. When Blackout is right, it cuts one. Most light after {total} questions takes the city.</>],
          [<CloudLightning key="i" size={20} weight="fill" />, <>Questions 4 and 8 are storm rounds, worth double.</>],
          [<ShieldCheck key="i" size={20} weight="fill" />, <>Two right in a row charges your gear: an Inverter to protect your light, or a Generator to double it.</>],
        ]
      : mode === "versus"
        ? [
            [<Lightning key="i" size={20} weight="fill" />, <>Player 1 lights {city.name} gold from the left, player 2 lights it green from the right.</>],
            [<UsersThree key="i" size={20} weight="fill" />, <>Player 1 uses <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd>, player 2 uses <kbd>H</kbd> <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd>, or tap your side of the screen.</>],
            [<CloudLightning key="i" size={20} weight="fill" />, <>Lock in once: no changes. If you are both right, the quicker one gets an extra block. Nothing here touches anyone&rsquo;s marks.</>],
          ]
        : [
            [<Lightning key="i" size={20} weight="fill" />, <>Nobody against you. Each right answer lights more of the city; {total} right lights all of it.</>],
            [<CloudLightning key="i" size={20} weight="fill" />, <>{setup.target ? <>To beat: {setup.target}.</> : <>Most right wins, then the quickest time.</>}</>],
          ];
  return (
    <div className="bo-brief">
      <p className="bo-brief__where">
        {subjectName}
        {topicName ? `: ${topicName}` : ""}
      </p>
      <h1>{title}</h1>
      <ul>
        {lines.map(([icon, text], i) => (
          <li key={i}>
            <span aria-hidden="true">{icon}</span>
            <p>{text}</p>
          </li>
        ))}
      </ul>
      <button ref={button} type="button" className="btn btn--primary btn--lg" onClick={onStart}>
        {mode === "duel" ? "Hold the line" : mode === "versus" ? "Both ready" : "Switch it on"}
      </button>
    </div>
  );
}
