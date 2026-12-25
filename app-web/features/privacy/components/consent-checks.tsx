import Link from "next/link";
import type { EducationLevel } from "@/lib/domain/student/types";

interface Props {
  level: EducationLevel | "teacher" | "adult" | "";
  errors: { notice?: string; guardian?: string; terms?: string };
  /** Field name for the notice box: sign-up has always called it "terms". */
  noticeName?: string;
  /** A linked parent has agreed themselves, so the student isn't asked to say one knows. */
  parentAgreed?: boolean;
}

const TEACHER_PROMISE = "I teach the students I'll invite, I'll use their results only to help them learn, and I'll keep my password to myself.";

const ADULT_PROMISE = "I'll use what I see about any student only to help them learn, and I'll keep my password to myself.";

/**
 * The privacy agreement, shared by sign-up and the one-time step for existing accounts. Secondary students (all
 * treated as under 18) also confirm that a parent or guardian knows. We ask for no parent details.
 */
export function ConsentChecks({ level, errors, noticeName = "notice", parentAgreed = false }: Props) {
  const noticeError = errors.notice ?? errors.terms;
  return (
    <fieldset className="pv-consent">
      <legend className="visually-hidden">Privacy</legend>
      <div>
        <label className="checkbox">
          <input type="checkbox" name={noticeName} aria-invalid={Boolean(noticeError)} aria-describedby={noticeError ? `${noticeName}-error` : undefined} />
          <span>
            I&apos;ve read the{" "}
            <Link href="/privacy" target="_blank" rel="noopener">
              privacy notice
            </Link>
            . {level === "teacher" ? TEACHER_PROMISE : level === "adult" ? ADULT_PROMISE : "I'll use Mindspark for my own learning and keep my password to myself."}
          </span>
        </label>
        {noticeError && (
          <p id={`${noticeName}-error`} className="field__error" role="alert">
            {noticeError}
          </p>
        )}
      </div>
      {level === "secondary" && parentAgreed && <p className="field__hint">Your parent or guardian has already read it and agreed.</p>}
      {level === "secondary" && !parentAgreed && (
        <div>
          <label className="checkbox">
            <input type="checkbox" name="guardian" aria-invalid={Boolean(errors.guardian)} aria-describedby={errors.guardian ? "guardian-error" : "guardian-hint"} />
            <span>
              A parent or guardian knows I&apos;m using Mindspark and has read the privacy notice.
              <small id="guardian-hint" className="pv-consent__hint">
                Show them the notice on your phone or this screen. We don&apos;t ask for their details.
              </small>
            </span>
          </label>
          {errors.guardian && (
            <p id="guardian-error" className="field__error" role="alert">
              {errors.guardian}
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}
