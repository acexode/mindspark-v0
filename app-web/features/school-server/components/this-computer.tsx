import { internetWords, roomState, roomWords, sizeWords, tutorWords } from "@/lib/domain/school-server/words";
import { dateWords } from "@/lib/domain/schools/calendar";
import type { ServerFacts } from "@/lib/server/hub/facts";

/** How the computer itself is doing, each thing with what it means. */
export function ThisComputer({ facts }: { facts: ServerFacts }) {
  const { helpers, free, version, computer } = facts;
  const internet = internetWords(helpers.internet);
  const tutor = tutorWords(helpers);
  const room = free === null ? "plenty" : roomState(free);
  return (
    <section className="srv-pc" aria-labelledby="srv-pc-title">
      <h2 id="srv-pc-title">This computer</h2>
      <dl>
        {free !== null && (
          <div data-worry={room === "plenty" ? undefined : room}>
            <dt>{sizeWords(free)} of room left</dt>
            <dd>{roomWords(free)}</dd>
          </div>
        )}
        <div>
          <dt>{internet.title}</dt>
          <dd>{internet.detail}</dd>
        </div>
        <div>
          <dt>{tutor.title}</dt>
          <dd>{tutor.detail}</dd>
        </div>
        <div>
          <dt>
            Mindspark {version.version}
            {version.built && `, made ${dateWords(version.built)}`}
          </dt>
          <dd>Windows calls this computer {computer}. To update, run the set-up from a newer Mindspark memory stick. Nothing is lost.</dd>
        </div>
      </dl>
    </section>
  );
}
