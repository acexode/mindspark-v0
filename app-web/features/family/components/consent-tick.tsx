import Link from "next/link";

/** A parent's own agreement for a child at school, worded the same wherever it is given. */
export function ConsentTick({ name, error }: { name: string; error?: string }) {
  return (
    <div>
      <label className="checkbox fam-tick">
        <input type="checkbox" name="agree" aria-invalid={Boolean(error)} aria-describedby={error ? "agree-error" : undefined} />
        <span>
          I&apos;m {name === "Your child" ? "my child" : name}&apos;s parent or guardian. I&apos;ve read the{" "}
          <Link href="/privacy" target="_blank" rel="noopener">
            privacy notice
          </Link>{" "}
          and I agree to them using Mindspark.
        </span>
      </label>
      {error && (
        <p id="agree-error" className="field__error fam-tick__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
