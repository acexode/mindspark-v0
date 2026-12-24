/** For someone with a slip and no camera. A plain form: the page it opens reads the code and says whose it is. */
export function SchoolCodeForm({ error, code }: { error?: string; code?: string }) {
  return (
    <form action="/my-school/join" className="cls-code ms-code">
      <label htmlFor="school-code">The code on your slip</label>
      <div>
        <input id="school-code" name="code" defaultValue={code} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={14} required aria-invalid={error ? true : undefined} aria-describedby={error ? "school-code-error" : undefined} />
        <button type="submit" className="btn btn--primary">
          Continue
        </button>
      </div>
      {error && (
        <p className="field__error" id="school-code-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
