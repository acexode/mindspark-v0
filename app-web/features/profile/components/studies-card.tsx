"use client";

import Link from "next/link";
import type { Route } from "next";
import { useState } from "react";
import { PencilSimple, X } from "@phosphor-icons/react";
import type { SelectableSubject } from "@/features/onboarding/lib/selectable-subjects";
import type { Programme } from "@/lib/content/schema";
import type { StudentProfile } from "@/lib/domain/student/types";
import { ProfileForm } from "./profile-form";

export interface StudyFact {
  label: string;
  value: string;
}

export interface EnrolledCourse {
  id: string;
  label: string;
  href: string;
  accent: string;
}

interface StudiesCardProps {
  facts: StudyFact[];
  courses: EnrolledCourse[];
  profile: StudentProfile;
  subjects: SelectableSubject[];
  programmes: Programme[];
  courseNoun: string;
}

/** The facts at a glance; Edit swaps them for the full form and folds back once it is saved. */
export function StudiesCard({ facts, courses, profile, subjects, programmes, courseNoun }: StudiesCardProps) {
  const [editing, setEditing] = useState(false);

  return (
    <section className="card card--padded studies-card" aria-labelledby="studies-title">
      <div className="studies-card__head">
        <h2 id="studies-title" className="heading-4">
          Your studies
        </h2>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing((open) => !open)} aria-expanded={editing}>
          {editing ? (
            <>
              <X size={16} aria-hidden /> Close
            </>
          ) : (
            <>
              <PencilSimple size={16} aria-hidden /> Edit
            </>
          )}
        </button>
      </div>

      {editing ? (
        <div className="studies-card__form">
          <ProfileForm profile={profile} subjects={subjects} programmes={programmes} onSaved={() => setEditing(false)} />
        </div>
      ) : (
        <>
          <dl className="facts">
            {facts.map((fact) => (
              <div key={fact.label} className="fact-row">
                <dt className="fact-row__key">{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
          {courses.length > 0 && (
            <div className="studies-card__courses">
              <span className="eyebrow">Your {courseNoun}s</span>
              <ul>
                {courses.map((course) => (
                  <li key={course.id}>
                    <Link href={course.href as Route} className="chip chip--link" style={{ ["--accent" as string]: course.accent }}>
                      {course.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
