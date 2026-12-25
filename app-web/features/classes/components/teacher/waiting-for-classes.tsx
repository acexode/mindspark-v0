import { listWords } from "@/lib/domain/schools/staff-rules";

/** Someone who works at a school that hasn't given them a class: what will happen, and who to ask. */
export function WaitingForClasses({ schools }: { schools: Array<{ school: string; names: string[] }> }) {
  return (
    <div className="tch-empty">
      <h2>You have no classes yet</h2>
      {schools.map(({ school, names }) => (
        <p key={school}>
          An administrator at {school} chooses who teaches what. {names.length > 0 ? `Ask ${names.length > 3 ? listWords(names.slice(0, 3)).replace(" and ", " or ") : listWords(names).replace(" and ", " or ")} to give you your classes.` : "Choose your own classes from the school's pages."}
        </p>
      ))}
      <p>They appear here straight away, with their students. Then you can set timed tests that mark themselves and see who needs help.</p>
    </div>
  );
}
