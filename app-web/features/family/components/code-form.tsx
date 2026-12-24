/** Typing in a code. A plain form, so it works before any script has loaded. */
export function CodeForm({ error }: { error?: string }) {
  return (
    <form action="/invited/family" method="get" className="fam-code">
      <label className="field__label" htmlFor="family-code">
        Code
      </label>
      <div className="fam-code__row">
        <input id="family-code" name="code" className={error ? "input is-error" : "input"} required maxLength={24} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={error ? true : undefined} aria-describedby={error ? "family-code-error" : "family-code-hint"} />
        <button type="submit" className="btn btn--primary">
          Continue
        </button>
      </div>
      {error ? (
        <p id="family-code-error" className="field__error" role="alert">
          {error}
        </p>
      ) : (
        <p id="family-code-hint" className="field__hint">
          You&apos;ll see whose code it is before anything is linked.
        </p>
      )}
    </form>
  );
}
