/** A username, and a password that is on screen this once. */
export function OnceOnly({ username, password }: { username: string; password: string | null }) {
  return (
    <dl className="fam-once">
      <div>
        <dt>Username</dt>
        <dd>{username}</dd>
      </div>
      {password && (
        <div>
          <dt>One-time password</dt>
          <dd>{password}</dd>
        </div>
      )}
    </dl>
  );
}
