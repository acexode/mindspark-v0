"use client";

import { CheckCircle } from "@phosphor-icons/react";
import type { DayMark } from "@/lib/domain/school-days/types";
import type { RegisterDay } from "@/lib/server/school-days/register";
import { Names } from "./register-check";

/** A register that has been taken: who by, when, and who was away. */
export function RegisterTaken({ register: { rows, taken, isToday, problem }, onChange }: { register: RegisterDay; onChange: () => void }) {
  const old = rows.filter((r) => !r.added);
  const added = rows.filter((r) => r.added).map((r) => r.name);
  const of = (mark: DayMark) => old.filter((r) => r.mark === mark).map((r) => r.name);
  const [absent, late, here] = [of("absent"), of("late"), of("here")];
  return (
    <section className="reg-taken" aria-labelledby="reg-taken-title">
      <CheckCircle size={26} weight="fill" aria-hidden />
      <div>
        <h2 id="reg-taken-title">{isToday ? "Today's register is taken" : "The register was taken"}</h2>
        <p role="status">
          {taken!.by}, {taken!.when}
        </p>
      </div>
      {absent.length + late.length === 0 ? (
        <p className="reg-taken__all">All {here.length} were here, and nobody was late.</p>
      ) : (
        <dl className="reg-names">
          <Names title="Absent" names={absent} mark="absent" />
          <Names title="Late" names={late} mark="late" />
          <div>
            <dt>Here</dt>
            <dd>{here.length}</dd>
          </div>
        </dl>
      )}
      {added.length > 0 && <p className="reg-taken__added">{added.join(", ")} joined the class since and {added.length === 1 ? "isn't" : "aren't"} on it yet.</p>}
      {!problem && (
        <button type="button" className="btn btn--secondary" onClick={onChange}>
          {added.length > 0 ? "Add them or change it" : "Change it"}
        </button>
      )}
    </section>
  );
}
