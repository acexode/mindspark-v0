import type { Subject } from "@/lib/content/schema";
import { startFromBeginningAndOpen, startPlacement } from "../server/actions";

/** What the check is, before it begins. */
export function PlacementIntro({ subject, about, passage, again }: { subject: Subject; about: number; passage: boolean; again: boolean }) {
  return (
    <section className="page pl-page pl-intro">
      <p className="eyebrow">{subject.name}</p>
      <h1>{again ? "Let’s look again at where you should start" : "Let’s find your place"}</h1>
      <p className="pl-intro__lead">
        About {about} questions, from work you may have met in earlier classes{passage ? ", with one short passage to read" : ""}. They get easier or harder as you go, so everyone meets
        some they cannot do.
      </p>
      <dl className="pl-facts">
        <div>
          <dt>Take your time</dt>
          <dd>Most people need {passage ? "7 to 10" : "5 to 8"} minutes. There is no clock, and you can stop and come back.</dd>
        </div>
        <div>
          <dt>Say so if it is new</dt>
          <dd>Choose “I haven’t learnt this yet” instead of guessing. It helps us more than a lucky guess.</dd>
        </div>
        <div>
          <dt>It is not a test score</dt>
          <dd>You get a place to start in each topic. Everything before it stays open to you.</dd>
        </div>
      </dl>
      <div className="pl-actions">
        <form action={startPlacement.bind(null, subject.id)}>
          <button type="submit" className="primary-action">
            Show me the first question
          </button>
        </form>
        <form action={startFromBeginningAndOpen.bind(null, subject.id)}>
          <button type="submit" className="pl-quiet">
            Start from the beginning
          </button>
        </form>
      </div>
    </section>
  );
}
