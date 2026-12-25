import Link from "next/link";
import type { Route } from "next";
import { registerDay, registerTerm } from "@/lib/server/school-days/register";
import type { RegisterPass } from "@/lib/server/school-days/access";
import { RegisterDesk } from "./register-desk";
import { RegisterTerm } from "./register-term";

interface Props {
  pass: Pick<RegisterPass, "school" | "repo" | "klass">;
  /** Where this page is, ready for one more thing in the address: "/teach/school/c1?tab=register&". */
  at: string;
  asked: { day?: string; show?: string };
}

/** A class's register: one day of it, or the term so far. The same for its class teacher and for an administrator. */
export async function RegisterView({ pass, at, asked }: Props) {
  if (asked.show === "term") {
    const term = await registerTerm(pass);
    return (
      <>
        <Link className="reg-switch" href={at.slice(0, -1) as Route}>
          Back to today&apos;s register
        </Link>
        {term ? <RegisterTerm term={term} hrefOf={(day) => `${at}day=${day}`} /> : <p className="reg-empty">Registers need the term&apos;s dates, and your school hasn&apos;t set them yet.</p>}
      </>
    );
  }
  const register = await registerDay(pass, asked.day);
  return (
    <>
      <div className="reg-day">
        <h2>{register.isToday ? `Today, ${register.dayName}` : register.dayName}</h2>
        <p>
          {!register.isToday && <Link href={at.slice(0, -1) as Route}>Today</Link>}
          <Link href={`${at}show=term` as Route}>Earlier days</Link>
        </p>
      </div>
      {register.problem && !register.taken ? (
        <p className="reg-empty">{register.problem}</p>
      ) : register.rows.length === 0 ? (
        <p className="reg-empty">Nobody is on this class&apos;s list yet. An administrator adds the students, and then you can take the register.</p>
      ) : (
        <RegisterDesk key={`${register.classId}${register.day}`} register={register} />
      )}
    </>
  );
}
