import Link from "next/link";
import { Compass } from "@phosphor-icons/react/dist/ssr";

export const metadata = { title: "Page not found — Mindspark" };

/** Outside the app shell on purpose: it also covers addresses that never existed, where there is no student to show. */
export default function NotFound() {
  return (
    <main className="not-found">
      <div className="not-found__art" aria-hidden>
        <Compass size={40} weight="duotone" />
      </div>
      <p className="eyebrow">Error 404</p>
      <h1>We couldn&apos;t find that page</h1>
      <p>The address may be mistyped, or the lesson may have moved. Your progress is safe.</p>
      <div className="not-found__actions">
        <Link className="btn btn--primary" href="/home">
          Go to today
        </Link>
        <Link className="btn btn--secondary" href="/library">
          Browse the library
        </Link>
      </div>
    </main>
  );
}
