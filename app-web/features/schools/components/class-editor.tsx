"use client";

import { useState } from "react";
import { X } from "@phosphor-icons/react";
import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { addClassSubjects, removeClass, removeClassSubject, renameClass, setClassTeacher, setTeacher } from "@/features/schools/server/class-actions";
import { plural } from "@/lib/domain/classes/labels";
import { PersonSelect, type Person } from "./person-select";

interface Klass {
  schoolId: string;
  classId: string;
  name: string;
}

export interface TaughtSubject {
  key: string;
  name: string;
  /** Mindspark has lessons and tests for it. */
  lessons: boolean;
  staffId: string | null;
  tests: number;
}

const testsStay = (tests: number, to: Person | null) =>
  tests > 0 ? <p>{plural(tests, "test")} already set {tests === 1 ? "stays" : "stay"} with the class{to ? `, and ${to.name} sees ${tests === 1 ? "it" : "them"} with every result` : " for whoever teaches it next"}.</p> : null;

export function ClassTeacher({ schoolId, classId, name, people, now }: Klass & { people: Person[]; now: string | null }) {
  return (
    <PersonSelect
      label={`Class teacher of ${name}`}
      people={people}
      now={now}
      empty="Nobody yet"
      ask={(from, to) => ({
        title: to ? `Make ${to.name} class teacher of ${name}?` : `Leave ${name} with no class teacher?`,
        body: <p>{from.name} can no longer see how the whole class is doing in every subject, only in what they teach it. This happens at once.</p>,
      })}
      save={(staffId) => setClassTeacher(schoolId, classId, staffId)}
    />
  );
}

/** Every subject the class takes and who teaches it. */
export function SubjectTeachers({ schoolId, classId, name, people, subjects, others }: Klass & { people: Person[]; subjects: TaughtSubject[]; others: Array<{ key: string; name: string }> }) {
  return (
    <>
      <div className="sch-tablewrap">
        <table className="sch-table sch-teachers">
          <thead>
            <tr>
              <th scope="col">Subject</th>
              <th scope="col">Teacher</th>
              <th scope="col">
                <span className="visually-hidden">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((s) => (
              <tr key={s.key}>
                <th scope="row">
                  {s.name}
                  {(!s.lessons || s.tests > 0) && <span>{s.lessons ? plural(s.tests, "test") : "No lessons or tests in Mindspark"}</span>}
                </th>
                <td>
                  <PersonSelect
                    label={`Who teaches ${name} ${s.name}`}
                    people={people}
                    now={s.staffId}
                    empty="Nobody yet"
                    ask={(from, to) => ({
                      title: to ? `Give ${name} ${s.name} to ${to.name}?` : `Take ${name} ${s.name} from ${from.name}?`,
                      body: (
                        <>
                          <p>{from.name} stops seeing this class and its results as soon as you do.</p>
                          {testsStay(s.tests, to)}
                        </>
                      ),
                    })}
                    save={(staffId) => setTeacher(schoolId, classId, s.key, staffId)}
                  />
                </td>
                <td className="sch-teachers__x">
                  <ConfirmButton
                    action={() => removeClassSubject(schoolId, classId, s.key)}
                    className="btn btn--ghost btn--sm"
                    label={`Take ${s.name} off ${name}`}
                    title={`Take ${s.name} off ${name}?`}
                    body={
                      <>
                        <p>{s.staffId ? `${people.find((p) => p.id === s.staffId)?.name ?? "Its teacher"} stops seeing the class in ${s.name} at once.` : `${name} will no longer be listed for ${s.name}.`}</p>
                        {s.tests > 0 && <p>Its {plural(s.tests, "test")} {s.tests === 1 ? "is" : "are"} put away, not deleted. Add the subject back and {s.tests === 1 ? "it returns" : "they return"} with every result.</p>}
                      </>
                    }
                    confirm="Take it off"
                    danger
                  >
                    <X size={16} aria-hidden />
                  </ConfirmButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {others.length > 0 && <AddSubject schoolId={schoolId} classId={classId} name={name} others={others} />}
    </>
  );
}

function AddSubject({ schoolId, classId, name, others }: Klass & { others: Array<{ key: string; name: string }> }) {
  const [key, setKey] = useState("");
  const { pending, error, run } = useAction();
  return (
    <form
      className="sch-inline"
      onSubmit={(e) => {
        e.preventDefault();
        if (key) run(() => addClassSubjects(schoolId, classId, [key]), () => setKey(""));
      }}
    >
      <select className="select" aria-label={`A subject to add to ${name}`} value={key} onChange={(e) => setKey(e.target.value)}>
        <option value="">Add a subject</option>
        {others.map((o) => (
          <option key={o.key} value={o.key}>
            {o.name}
          </option>
        ))}
      </select>
      <button type="submit" className="btn btn--secondary" disabled={!key || pending}>
        {pending ? "Adding…" : "Add"}
      </button>
      {error && <p className="field__error" role="alert">{error}</p>}
    </form>
  );
}

export function RenameClass({ schoolId, classId, level, arm }: { schoolId: string; classId: string; level: string; arm: string }) {
  const [draft, setDraft] = useState(arm);
  const { pending, error, run } = useAction();
  return (
    <form
      className="sch-inline"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => renameClass(schoolId, classId, draft));
      }}
    >
      <label htmlFor="arm">{level}</label>
      <input id="arm" className={error ? "input is-error" : "input"} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={20} autoComplete="off" placeholder="No arm" aria-invalid={error ? true : undefined} aria-describedby={error ? "arm-error" : undefined} />
      <button type="submit" className="btn btn--secondary" disabled={pending || draft.trim() === arm}>
        {pending ? "Saving…" : "Rename"}
      </button>
      {error && <p id="arm-error" className="field__error" role="alert">{error}</p>}
    </form>
  );
}

export function DeleteClass({ schoolId, classId, name, tests }: Klass & { tests: number }) {
  return (
    <ConfirmButton
      action={() => removeClass(schoolId, classId, tests)}
      className="btn btn--secondary tch-danger"
      title={`Delete ${name}?`}
      body={
        tests > 0 ? (
          <p>
            {plural(tests, "test")} set for {name} {tests === 1 ? "goes" : "go"} with it, and every result. This can&apos;t be undone. What students learnt stays in their own accounts.
          </p>
        ) : (
          <p>It has no students and no tests. Its teachers are free of it at once.</p>
        )
      }
      confirm={tests > 0 ? `Delete it with ${plural(tests, "test")}` : "Delete the class"}
      danger
    >
      Delete the class
    </ConfirmButton>
  );
}
