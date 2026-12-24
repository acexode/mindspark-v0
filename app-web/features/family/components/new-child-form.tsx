"use client";

import { useActionState, useState } from "react";
import { At, User, Warning } from "@phosphor-icons/react";
import { PasswordField } from "@/features/auth/components/password-field";
import { TextField } from "@/features/auth/components/text-field";
import { addChild, type AddChildState } from "@/features/family/server/parent-actions";
import type { ClassChoice } from "@/lib/server/family/make-child";
import { ConsentTick } from "./consent-tick";
import { LogInSlip } from "./log-in-slip";

const INITIAL: AddChildState = {};

const notUsual = (classes: ClassChoice[], classId: string) => new Set(classes.find((c) => c.id === classId)?.subjects.flatMap((s) => (s.usual ? [] : [s.id])));

export function NewChildForm({ classes }: { classes: ClassChoice[] }) {
  const [state, action, pending] = useActionState(addChild, INITIAL);
  const [name, setName] = useState("");
  const [classId, setClassId] = useState("");
  const [way, setWay] = useState<"together" | "one-time">("together");
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const errors = state.errors ?? {};
  const subjects = classes.find((c) => c.id === classId)?.subjects ?? [];
  const first = name.trim().split(/\s+/)[0] ?? "";
  const toggle = (id: string) => setOff((was) => new Set(was.has(id) ? [...was].filter((x) => x !== id) : [...was, id]));

  if (state.made) return <LogInSlip {...state.made} />;
  return (
    <form action={action} className="fam-new" noValidate>
      <header className="fam-head">
        <h1>Make your child&apos;s account</h1>
        <p>They&apos;ll log in with the username and password you set here.</p>
      </header>
      {errors.form && (
        <p className="banner banner--error" role="alert">
          <Warning size={20} aria-hidden /> {errors.form}
        </p>
      )}
      <TextField id="nc-name" name="name" label="Your child's name" Icon={User} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
      <div className="field">
        <label className="field__label" htmlFor="nc-class">
          Class
        </label>
        <select id="nc-class" className={errors.classId ? "input is-error" : "input"} value={classId} onChange={(e) => { setClassId(e.target.value); setOff(notUsual(classes, e.target.value)); }} aria-invalid={Boolean(errors.classId)} aria-describedby={errors.classId ? "nc-class-error" : undefined}>
          <option value="">Choose the class</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {/* React clears a form after each try, and would empty a select that names itself. */}
        <input type="hidden" name="classId" value={classId} />
        {errors.classId && (
          <p id="nc-class-error" className="field__error" role="alert">
            {errors.classId}
          </p>
        )}
      </div>
      {subjects.length > 0 && (
        <fieldset className="fam-subjects">
          <legend className="field__label">Subjects</legend>
          <p className="field__hint">Tick what they take. They can change this later.</p>
          <div>
            {subjects.map((s) => (
              <label key={s.id}>
                <input type="checkbox" checked={!off.has(s.id)} onChange={() => toggle(s.id)} /> {s.name}
                {!off.has(s.id) && <input type="hidden" name="subject" value={s.id} />}
              </label>
            ))}
          </div>
          {errors.subjects && (
            <p className="field__error" role="alert">
              {errors.subjects}
            </p>
          )}
        </fieldset>
      )}
      <TextField id="nc-username" name="username" label="Username" Icon={At} autoComplete="off" autoCapitalize="none" spellCheck={false} defaultValue={state.values?.username} hint="They log in with this. Letters, numbers, dots and underscores, with nothing private like a birthday." error={errors.username} />
      <fieldset className="fam-choice">
        <legend className="field__label">Password</legend>
        <input type="hidden" name="way" value={way} />
        <Way on={way === "together"} pick={() => setWay("together")} title="We'll choose it together" hint={`${first || "Your child"} is here with you.`} />
        <Way on={way === "one-time"} pick={() => setWay("one-time")} title="Make one for us" hint="It works once, then they choose their own." />
      </fieldset>
      {way === "together" && <PasswordField autoComplete="new-password" error={errors.password} meter />}
      <ConsentTick name={first || "this child"} error={errors.agree} />
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
        {pending ? "Making the account…" : "Make the account"}
      </button>
    </form>
  );
}

function Way({ on, pick, title, hint }: { on: boolean; pick: () => void; title: string; hint: string }) {
  return (
    <label className={on ? "choice-card is-on" : "choice-card"}>
      <input type="radio" name="way-choice" className="fam-radio" checked={on} onChange={pick} />
      <span>
        <strong>{title}</strong>
        <small>{hint}</small>
      </span>
    </label>
  );
}
