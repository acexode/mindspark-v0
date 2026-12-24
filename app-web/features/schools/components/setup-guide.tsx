import Link from "next/link";
import { Check, LockSimple } from "@phosphor-icons/react/dist/ssr";
import { getCountry } from "@/lib/content/countries";
import { plural } from "@/lib/domain/classes/labels";
import { schoolYears, todayIn } from "@/lib/domain/schools/calendar";
import type { SetupStep, SetupView } from "@/lib/domain/schools/setup";
import type { School } from "@/lib/domain/schools/types";
import type { ClassLine } from "@/lib/server/schools/overview";
import type { subjectRows } from "@/lib/server/schools/subject-rows";
import { CalendarForm } from "./calendar-form";
import { ClassMaker } from "./class-maker";
import { StepButtons } from "./step-buttons";
import { SubjectsTable } from "./subjects-table";

const NAMES: Record<SetupStep, string> = { calendar: "Dates", classes: "Classes", subjects: "Subjects", staff: "Staff", students: "Students" };

interface Props {
  school: School;
  view: SetupView;
  /** The step on the page. */
  step: SetupStep;
  classes: ClassLine[];
  table: Awaited<ReturnType<typeof subjectRows>>;
  staff: number;
}

/** Setting the school up, a step at a time. Every step can be left for later and come back to. */
export function SetupGuide({ school, view, step, classes, table, staff }: Props) {
  const at = `/school/${school.id}`;
  const left = view.steps.filter((s) => s.state === "todo" || s.state === "locked").length;
  return (
    <section className="sch-setup" aria-labelledby="setup-title">
      <nav className="sch-steps" aria-label="Setting up">
        <h2 id="setup-title">Set up the school</h2>
        <p>{left === 1 ? "One step left." : `${left} steps left.`}</p>
        <ol>
          {view.steps.map((s) => (
            <li key={s.id} data-state={s.state}>
              {s.state === "locked" ? (
                <span className="sch-steps__line">
                  <i aria-hidden>
                    <LockSimple size={14} weight="bold" />
                  </i>
                  {NAMES[s.id]} <small>After our call</small>
                </span>
              ) : (
                <Link className="sch-steps__line" href={`${at}?step=${s.id}`} aria-current={s.id === step ? "step" : undefined} scroll={false}>
                  <i aria-hidden>{s.state === "done" && <Check size={14} weight="bold" />}</i>
                  {NAMES[s.id]}
                  {s.state === "skipped" && <small>Left for later</small>}
                  {s.state === "done" && <span className="visually-hidden">, done</span>}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="sch-step">
        <Step school={school} step={step} classes={classes} table={table} staff={staff} />
      </div>
    </section>
  );
}

function Step({ school, step, classes, table, staff }: Omit<Props, "view">) {
  const country = getCountry(school.country);
  const at = `/school/${school.id}`;
  const later = <StepButtons schoolId={school.id} step={step} skip="Leave it for later" />;
  if (step === "calendar") {
    return (
      <>
        <Head title="When does this term run?">Reports and results are kept term by term, so Mindspark needs to know which one this is.</Head>
        <CalendarForm schoolId={school.id} calendar={school.calendar} yearLabel={country.yearLabel} terms={country.terms} years={schoolYears(todayIn(country.timeZone))} setup />
        {later}
      </>
    );
  }
  if (step === "classes") {
    return (
      <>
        <Head title="Which classes do you have?">Tick the levels and type the arms once. If one level is different, add it on its own.</Head>
        {classes.length > 0 && <ClassNames classes={classes} at={at} />}
        <ClassMaker schoolId={school.id} levels={country.classes.map(({ id, name }) => ({ id, name }))} existing={classes} />
        <div className="sch-step__end">
          <StepButtons schoolId={school.id} step="classes" done={classes.length > 0 ? "That's all of them" : undefined} skip={classes.length > 0 ? undefined : "Leave it for later"} />
        </div>
      </>
    );
  }
  if (step === "subjects") {
    return (
      <>
        <Head title="What do you teach?">Tick each subject, and untick a level that doesn&apos;t take it. One class can differ: change that on its own page later.</Head>
        <SubjectsTable schoolId={school.id} {...table} setup />
        {later}
      </>
    );
  }
  if (step === "staff") {
    return (
      <>
        <Head title="Who works here?">Each person gets their own link, which you send them on WhatsApp. They see only the classes you give them.</Head>
        <div className="sch-step__go">
          <p>{staff > 1 ? `${staff} people work here so far.` : "Only you so far."}</p>
          <Link className="btn btn--primary" href={`${at}/staff/invite`}>
            Invite someone
          </Link>
        </div>
        <StepButtons schoolId={school.id} step="staff" done={staff > 1 ? "That's everyone for now" : undefined} skip={staff > 1 ? undefined : "Leave it for later"} />
      </>
    );
  }
  return (
    <>
      <Head title="Who learns here?">Add a class list, and Mindspark makes a log-in for each student, or links the account they have already.</Head>
      <div className="sch-step__go">
        <p>{classes.length > 0 ? "Have the class lists ready: names, and admission numbers if you use them." : "Add your classes first, so there is somewhere to put them."}</p>
        <Link className="btn btn--primary" href={classes.length > 0 ? `${at}/students` : `${at}?step=classes`}>
          {classes.length > 0 ? "Add students" : "Go to classes"}
        </Link>
      </div>
      {later}
    </>
  );
}

function Head({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <header className="sch-step__head">
      <h3>{title}</h3>
      <p>{children}</p>
    </header>
  );
}

/** The classes made so far, a line for each level. */
function ClassNames({ classes, at }: { classes: ClassLine[]; at: string }) {
  return (
    <div className="sch-names">
      <p>{plural(classes.length, "class", "classes")} so far</p>
      <ul>
        {classes.map((c) => (
          <li key={c.id}>
            <Link href={`${at}/classes/${c.id}`}>{c.name}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
