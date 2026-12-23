"use client";

import { useState } from "react";
import { deleteClass, renameClass, renewCode, setJoining } from "@/features/classes/server/teacher-actions";
import { showClassCode } from "@/lib/domain/classes/code";
import { plural } from "@/lib/domain/classes/labels";
import { LIMITS } from "@/lib/domain/classes/words";
import { ConfirmButton } from "./confirm-button";
import { useAction } from "./use-action";

interface Props {
  classId: string;
  name: string;
  code: string;
  joining: boolean;
  students: number;
  tests: number;
}

export function SettingsTab({ classId, name, code, joining, students, tests }: Props) {
  const [draft, setDraft] = useState(name);
  const rename = useAction();
  const door = useAction();
  return (
    <section className="tch-section tch-settings" aria-label="Class settings">
      <form
        className="tch-setting"
        onSubmit={(e) => {
          e.preventDefault();
          rename.run(() => renameClass(classId, draft));
        }}
      >
        <div>
          <h2>
            <label htmlFor="rename">Class name</label>
          </h2>
          <p>Your students see the new name straight away.</p>
        </div>
        <div className="tch-setting__do">
          <input id="rename" className="input" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={LIMITS.className} autoComplete="off" />
          <button type="submit" className="btn btn--secondary" disabled={rename.pending || draft.trim() === name}>
            Save
          </button>
        </div>
        {rename.error && <p className="field__error" role="alert">{rename.error}</p>}
      </form>

      <div className="tch-setting">
        <div>
          <h2>Joining</h2>
          <p>{joining ? "Open. Anyone with the code can join. Close it once everyone is in." : "Closed. The code does nothing until you open joining again. Students already in are not affected."}</p>
        </div>
        <div className="tch-setting__do">
          <button type="button" className="btn btn--secondary" disabled={door.pending} onClick={() => door.run(() => setJoining(classId, !joining))}>
            {joining ? "Close joining" : "Open joining"}
          </button>
        </div>
        {door.error && <p className="field__error" role="alert">{door.error}</p>}
      </div>

      <div className="tch-setting">
        <div>
          <h2>Class code</h2>
          <p>
            Now <b className="tch-code-inline">{showClassCode(code)}</b>. Make a new one if it has reached people outside the class.
          </p>
        </div>
        <div className="tch-setting__do">
          <ConfirmButton action={() => renewCode(classId)} className="btn btn--secondary" title="Make a new code?" body={<p>{showClassCode(code)} stops working at once. Students already in the class stay in it.</p>} confirm="Make a new code">
            New code
          </ConfirmButton>
        </div>
      </div>

      <div className="tch-setting">
        <div>
          <h2>Delete this class</h2>
          <p>Removes the class, its tests and their results for good. Print any results you want to keep first.</p>
        </div>
        <div className="tch-setting__do">
          <ConfirmButton
            action={() => deleteClass(classId)}
            className="btn btn--secondary tch-danger"
            title={`Delete ${name}?`}
            body={<p>{plural(students, "student")} will leave the class, and {plural(tests, "test")} and every result will be deleted. This can&apos;t be undone. What your students learnt stays in their own accounts.</p>}
            confirm="Delete the class"
            danger
          >
            Delete class
          </ConfirmButton>
        </div>
      </div>
    </section>
  );
}
