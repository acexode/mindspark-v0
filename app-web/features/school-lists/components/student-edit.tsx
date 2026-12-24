"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { MAX_ADMISSION, MAX_NAME } from "@/lib/domain/school-lists/names";
import type { ClassChoice, ListedStudent } from "@/lib/server/school-lists/list";
import { bringBack, correctStudent, markLeft, moveStudent, takeOff } from "../server/list-actions";

interface Props {
  schoolId: string;
  student: ListedStudent;
  classes: ClassChoice[];
}

/** An administrator's changes to one name. */
export function StudentEdit({ schoolId, student, classes }: Props) {
  const [name, setName] = useState(student.name);
  const [number, setNumber] = useState(student.admissionNo);
  const { pending, error, run } = useAction();
  const same = name.trim() === student.name && number.trim() === student.admissionNo;
  return (
    <form
      className="sl-edit"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => correctStudent(schoolId, student.id, name, number));
      }}
    >
      <div className="field">
        <label className="field__label" htmlFor="st-name">
          Name on the list
        </label>
        <input id="st-name" className="input" value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? "st-error" : undefined} />
      </div>
      <div className="field">
        <label className="field__label" htmlFor="st-number">
          Admission number
        </label>
        <input id="st-number" className="input" value={number} maxLength={MAX_ADMISSION} onChange={(e) => setNumber(e.target.value)} aria-describedby={error ? "st-error" : undefined} />
      </div>
      <button type="submit" className="btn btn--secondary" disabled={pending || same}>
        {pending ? "Saving…" : "Save"}
      </button>
      {error && (
        <p className="field__error" id="st-error" role="alert">
          {error}
        </p>
      )}
      {!student.leftAt && <MoveClass schoolId={schoolId} student={student} classes={classes} />}
    </form>
  );
}

function ClassPicker({ id, label, value, set, classes }: { id: string; label: string; value: string; set: (id: string) => void; classes: ClassChoice[] }) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="select" value={value} onChange={(e) => set(e.target.value)}>
        {!value && <option value="">Choose a class</option>}
        {classes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function MoveClass({ schoolId, student, classes }: Props) {
  const [to, setTo] = useState(student.classId ?? "");
  const chosen = classes.find((c) => c.id === to);
  return (
    <>
      <ClassPicker id="st-class" label="Class" value={to} set={setTo} classes={classes} />
      {chosen && to !== student.classId && (
        <ConfirmButton
          action={() => moveStudent(schoolId, student.id, to)}
          className="btn btn--secondary"
          title={`Move ${student.name} to ${chosen.name}?`}
          body={<p>The teachers of {chosen.name} see their learning instead of the teachers of {student.className}. What they did in {student.className}&apos;s tests stays theirs, and leaves that class&apos;s lists.</p>}
          confirm={`Move to ${chosen.name}`}
        >
          Move
        </ConfirmButton>
      )}
    </>
  );
}

/** Leaving, coming back, and names added by mistake. */
export function StudentLeaving({ schoolId, student, classes }: Props) {
  const router = useRouter();
  const [to, setTo] = useState("");
  if (student.leftAt) {
    return (
      <div className="sl-edit">
        <ClassPicker id="back-class" label="Bring them back into" value={to} set={setTo} classes={classes} />
        <ConfirmButton action={() => (to ? bringBack(schoolId, student.id, to) : Promise.resolve({ ok: false as const, message: "Choose a class first." }))} className="btn btn--secondary" title={`Bring ${student.name} back?`} body={<p>Their name goes back on the class list. They&apos;ll be asked again before staff can see their learning.</p>} confirm="Bring back">
          Bring back
        </ConfirmButton>
      </div>
    );
  }
  const unused = student.state === "none" || student.state === "waiting";
  return (
    <div className="sl-leaving">
      <ConfirmButton
        action={() => markLeft(schoolId, student.id)}
        className="btn btn--secondary"
        title={`Mark ${student.name} as having left?`}
        body={
          <>
            <p>They come off the class list, and staff can&apos;t see their learning or help with their password from now on.</p>
            <p>Their account and everything they&apos;ve learnt stay theirs. You can bring them back.</p>
          </>
        }
        confirm="They have left"
        danger
      >
        They have left the school
      </ConfirmButton>
      {unused && (
        <ConfirmButton
          action={async () => {
            const done = await takeOff(schoolId, student.id);
            if (done.ok) router.push(`/school/${schoolId}/students`);
            return done;
          }}
          className="btn btn--ghost tch-danger"
          title={`Take ${student.name} off the list?`}
          body={<p>For a name added by mistake. {student.state === "waiting" ? "Their unused log-in is deleted too. " : ""}This can&apos;t be undone, but you can add the name again.</p>}
          confirm="Take off the list"
          danger
        >
          Added by mistake
        </ConfirmButton>
      )}
    </div>
  );
}
