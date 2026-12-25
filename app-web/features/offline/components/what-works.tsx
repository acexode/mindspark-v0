import { Check, WifiHigh } from "@phosphor-icons/react";

const WORKS = ["Lessons and their quick checks", "Practice, marked straight away", "Revision cards", "The calculator"];
const NEEDS = ["The tutor", "Quizzes, mock exams and class tests", "Homework help and Study Lab", "The Arena, the Board and practicals"];

/** What a student can count on without a connection, and what they can't. */
export function WhatWorks() {
  return (
    <div className="ofl-works">
      <section aria-labelledby="ofl-works-yes">
        <h2 id="ofl-works-yes">Works without a connection</h2>
        <ul>
          {WORKS.map((line) => (
            <li key={line}>
              <Check size={16} weight="bold" className="ofl-ok" aria-hidden /> {line}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="ofl-works-no">
        <h2 id="ofl-works-no">Needs a connection</h2>
        <ul>
          {NEEDS.map((line) => (
            <li key={line}>
              <WifiHigh size={16} aria-hidden /> {line}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
