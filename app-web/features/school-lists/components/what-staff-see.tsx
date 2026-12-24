import { JOB_TITLES, NEVER, SEES, type StaffJob } from "@/lib/domain/school-lists/sees";

const ORDER: StaffJob[] = ["teacher", "class-teacher", "admin"];

/** The same words before agreeing and ever after, straight from the list the rule is checked against. */
export function WhatStaffSee() {
  return (
    <div className="ms-sees">
      {ORDER.map((job) => (
        <section key={job}>
          <h3>{JOB_TITLES[job]}</h3>
          <ul>
            {SEES[job].map((s) => (
              <li key={s.sight}>{s.words}</li>
            ))}
          </ul>
        </section>
      ))}
      <section data-never>
        <h3>Nobody at school sees</h3>
        <ul>
          {NEVER.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
