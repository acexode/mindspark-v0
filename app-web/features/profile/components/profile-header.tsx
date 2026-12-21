import Link from "next/link";
import { SignOut } from "@phosphor-icons/react/dist/ssr";
import { logOut } from "@/features/auth/server/actions";

interface ProfileHeaderProps {
  name: string;
  /** What they log in with ("@username" or an email), or null for a guest on this laptop. */
  signInName: string | null;
  /** ISO time the account was made. */
  joinedAt: string | null;
}

function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "MS"
  );
}

/** Who is signed in, with the way out. A guest sees what a guest has and a way to make an account. */
export function ProfileHeader({ name, signInName, joinedAt }: ProfileHeaderProps) {
  const joined = joinedAt ? new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(new Date(joinedAt)) : null;

  return (
    <header className="profile-header">
      <span className="avatar profile-header__avatar" aria-hidden>
        {initials(name)}
      </span>
      <div className="profile-header__id">
        <h1>{name || "Student"}</h1>
        <p className="text-sm text-muted">
          {signInName ? `${signInName}${joined ? ` · joined ${joined}` : ""}` : "Guest on this laptop. Your progress stays here."}
        </p>
      </div>
      {signInName ? (
        <form action={logOut}>
          <button type="submit" className="btn btn--ghost">
            <SignOut size={18} aria-hidden /> Log out
          </button>
        </form>
      ) : (
        <Link className="btn btn--secondary" href="/signup">
          Create an account
        </Link>
      )}
    </header>
  );
}
