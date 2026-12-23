"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import type { Route } from "next";
import { ArrowLeft, ArrowCounterClockwise } from "@phosphor-icons/react";
import type { PublicConstruction } from "@/lib/content/construction-schema";
import { summarise } from "@/lib/domain/board/describe";
import type { BoardDoc, BoardLink } from "@/lib/domain/board/types";
import type { Box } from "@/lib/domain/board/view";
import { BoardStore } from "../engine/board";
import type { Pointers } from "../engine/pointers";
import { checkDrawing, showStep, startAgain, type Checked, type Step } from "../server/construction-actions";
import { BoardSurface } from "./board-surface";
import { ConstructionTask } from "./construction-task";
import { GeometryForm } from "./geometry-form";
import { Hint } from "./hint";
import { ObjectList } from "./object-list";
import { SheetActions } from "./sheet-actions";
import { Tray } from "./tray";
import { useActing } from "./use-acting";
import { SAVE_WORDS, useAutosave } from "./use-autosave";
import { useBoard } from "./use-board";
import { useKeys } from "./use-keys";
import { ZoomDial } from "./zoom-dial";

export interface ConstructionRoomProps {
  task: PublicConstruction;
  start: { id: string; rev: number; link: BoardLink; doc: BoardDoc };
  /** Room for the whole construction, so the board opens with space to work in. */
  room: Box | null;
  /** Steps already looked at on this drawing. */
  seen: Step[];
  /** The student is answering a theory question about this task in another tab: no steps, no reasons, until it is written. */
  answering: boolean;
  subtopicName: string;
  doneBefore: boolean;
  back: { href: string; label: string };
  next: { href: string; title: string } | null;
}

type Verdict = Extract<Checked, { ok: true }>;

/** One construction task: the sheet with the geometry set, and the task, its steps and the check beside it. */
export function ConstructionRoom({ task, start, room, seen, answering, subtopicName, doneBefore, back, next }: ConstructionRoomProps) {
  const [board] = useState(() => new BoardStore(start.doc, { mode: "geometry", tool: task.tools.includes("compass") ? "compass" : "move" }));
  const pointers = useRef<Pointers | null>(null);
  const target = useMemo(() => ({ id: start.id, rev: start.rev, link: start.link }), [start]);
  const save = useAutosave(board, target, task.title);
  const [steps, setSteps] = useState<Step[]>(seen);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Plain state, not a transition: the check is acted out frame by frame, which would hold a transition back until the end.
  const [checking, setChecking] = useState(false);
  const [asking, startAsk] = useTransition();
  const { acting, play, stop } = useActing(board);
  const doc = useBoard(board, (s) => s.doc);
  const said = useBoard(board, (s) => s.said);
  useKeys(board, pointers, task.tools);

  // A verdict is about the drawing it was given for: adding to it or rubbing out puts the verdict away.
  const count = doc.geo.length;
  const judged = useRef(count);
  useEffect(() => {
    if (count !== judged.current) setVerdict(null);
    judged.current = count;
  }, [count]);

  const act = (v: Verdict) =>
    play(v.result.moves, () => {
      if (v.result.status === "done") board.set({ glow: new Set(v.result.targets.flatMap((t) => t.id ?? [])), tool: "move" });
    });

  const check = async () => {
    setChecking(true);
    setProblem(null);
    setVerdict(null);
    board.set({ ghost: [], glow: new Set(), geoPicked: null });
    const reply = await checkDrawing(task.id, board.state.doc.geo, answering).catch(() => ({ ok: false as const, message: "The check could not be reached. Try again in a moment." }));
    setChecking(false);
    if (!reply.ok) return setProblem(reply.message);
    judged.current = board.state.doc.geo.length;
    setVerdict(reply);
    act(reply);
  };

  const reveal = (n: number) => {
    const known = steps[n - 1];
    if (known) return board.set({ ghost: board.state.ghost === known.objects ? [] : known.objects });
    startAsk(async () => {
      const reply = await showStep(task.id, n);
      if (!reply.ok) return setProblem(reply.message);
      setSteps((s) => [...s, reply.step]);
      board.set({ ghost: reply.step.objects });
    });
  };

  const restart = () => {
    stop();
    setVerdict(null);
    setSteps([]);
    board.set({ ghost: [], glow: new Set() });
    board.commit({ ...board.state.doc, geo: task.start }, "Started again.");
    void startAgain(task.id);
  };

  return (
    <div className="bd-room bd-room--task" data-panel>
      <header className="bd-top bd-top--task">
        <Link className="bd-top__back" href={back.href as Route} aria-label={back.label}>
          <ArrowLeft size={20} aria-hidden />
        </Link>
        <div className="bd-top__name">
          <h1>{task.title}</h1>
          <span className="bd-top__save" data-state={save} role={save === "stale" ? "alert" : undefined}>
            {save === "saved" && doc.geo.length === task.start.length ? "" : SAVE_WORDS[save]}
          </span>
        </div>
        <SheetActions board={board} title={task.title} fixedPaper>
          <button type="button" className="bd-act" aria-label="Start again" title="Start again" onClick={restart} disabled={doc.geo.length === task.start.length && steps.length === 0}>
            <ArrowCounterClockwise size={20} aria-hidden />
          </button>
        </SheetActions>
      </header>

      <div className="bd-stage" data-acting={acting || undefined}>
        <BoardSurface board={board} home={room} label={summarise(doc)} describedBy="bd-objects" onPointers={(p) => void (pointers.current = p)}>
          {acting ? (
            <p className="bd-hint bd-hint--acting" role="status">
              {verdict?.result.status === "done" ? "Moving the points. It stays true…" : "Moving the points. Watch what comes apart…"}
            </p>
          ) : (
            <Hint board={board} pointers={pointers} />
          )}
        </BoardSurface>
        <Tray board={board} allowed={task.tools} />
        <ZoomDial board={board} />
      </div>

      <aside className="bd-side bd-side--task" aria-label="The task">
        <ConstructionTask
          task={task}
          steps={steps}
          answering={answering}
          asking={asking}
          checking={checking || acting}
          verdict={verdict}
          problem={problem}
          subtopicName={subtopicName}
          doneBefore={doneBefore}
          next={next}
          back={back}
          onReveal={reveal}
          onCheck={() => void check()}
          onWatch={() => verdict && act(verdict)}
          onRestart={restart}
        />
        <details className="bd-form bd-objects-more" id="bd-objects">
          <summary>What is on the board</summary>
          <div>
            <ObjectList board={board} kinds={["geo"]} />
          </div>
        </details>
        <GeometryForm board={board} allowed={task.tools} />
      </aside>
      <p className="sr-only" role="status">
        {said}
      </p>
    </div>
  );
}
