"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Buildings } from "@phosphor-icons/react";
import type { Happened } from "@/lib/server/school-lists/who";
import { newsSeen } from "../server/student-actions";

interface Props {
  news: Happened[];
  /** Schools waiting for a yes. */
  toAgree: Array<{ schoolId: string; school: string; className: string }>;
}

/** Home's one card about school and account: something to answer, or what somebody else did. Calm, and gone once read. */
export function SchoolNews({ news, toAgree }: Props) {
  const [pending, start] = useTransition();
  const [first] = toAgree;
  if (news.length === 0 && !first) return null;
  return (
    <section className="cls-notice ms-news" aria-labelledby="school-news">
      <Buildings size={28} weight="duotone" aria-hidden />
      <div>
        <h2 id="school-news">{news.length > 0 ? "About your account" : `${first!.school} has you in ${first!.className}`}</h2>
        {news.length > 0 ? (
          <ul>
            {news.slice(0, 3).map((n) => (
              <li key={n.id}>
                {n.said}{" "}
                <span>
                  {n.by}, {n.when}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>Your teachers can&apos;t see how you&apos;re doing yet. Read what they would see, and decide.</p>
        )}
      </div>
      <div className="ms-news__do">
        {news.length > 0 ? (
          <>
            <button type="button" className="btn btn--secondary" disabled={pending} onClick={() => start(newsSeen)}>
              OK, thanks
            </button>
            <Link href="/profile/who-can-see">Who can see my work</Link>
          </>
        ) : (
          <Link className="btn btn--primary" href="/my-school/agree">
            Read and decide
          </Link>
        )}
      </div>
    </section>
  );
}
