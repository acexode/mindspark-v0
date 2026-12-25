"use client";

import { usePathname } from "next/navigation";
import { CheckCircle } from "@phosphor-icons/react";
import { LogoMark } from "@/components/layout/logo-mark";

interface Pitch {
  title: string;
  benefits: string[];
}

const STUDENT: Pitch = {
  title: "Learn it. Practise it. Prove it.",
  benefits: ["Lessons, practice and quizzes for every subject you study", "A tutor that knows exactly what you are reading", "Works offline on this laptop, with progress that stays with you"],
};

/** A school's own computer, being set up. */
const SERVER: Pitch = {
  title: "One computer for the whole school.",
  benefits: ["Every phone and laptop on the school's Wi-Fi can use it", "No internet needed, and students' work stays in the school", "A safety copy is made every night"],
};

/** Who each sign-up page talks to. Every other page here talks to students. */
const PITCHES: Record<string, Pitch> = {
  "/signup/school": {
    title: "See what every class understands.",
    benefits: ["Your classes, teachers and students in one place", "Timed tests that mark themselves", "Each teacher sees their own classes, and nothing more"],
  },
  "/server/set-up": SERVER,
  "/signup/parent": {
    title: "Know how your child is doing.",
    benefits: ["What they studied this week, in plain words", "Where they need help, and one thing you can do", "Their private chats and notes stay theirs"],
  },
};

/** The brand side of the sign-up and log-in screens. Decorative: the form on the other side is the page. */
export function AuthPanel() {
  const { title, benefits } = PITCHES[usePathname()] ?? STUDENT;
  return (
    <aside className="auth-panel" aria-label="About Mindspark">
      <div className="auth-panel__brand">
        <span className="logo__mark">
          <LogoMark />
        </span>
        <span className="logo__wordmark">Mindspark</span>
      </div>
      <div className="auth-panel__pitch">
        <h2>{title}</h2>
        <ul>
          {benefits.map((benefit) => (
            <li key={benefit}>
              <CheckCircle size={20} weight="fill" aria-hidden /> {benefit}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
