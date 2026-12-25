import Link from "next/link";
import type { Route } from "next";

/** Nothing can be printed, or read by anybody, until the results are published. */
export function NotPublished({ at, className, published }: { at: string; className: string; published: boolean }) {
  return (
    <div className="tch-empty">
      <h2>{published ? "There are no report sheets here" : "These results aren't published yet"}</h2>
      <p>{published ? `No student in ${className} had a result this term.` : `The report sheets for ${className} are made when you publish. After that you can print them, and students and parents can read them.`}</p>
      <Link className="btn btn--primary" href={at as Route}>
        See where {className} stands
      </Link>
    </div>
  );
}
