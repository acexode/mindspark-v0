"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { plain } from "@/lib/domain/school-lists/names";
import { LOGIN_WORDS } from "@/lib/domain/school-lists/status";
import type { ClassChoice, ListedStudent } from "@/lib/server/school-lists/list";

interface Props {
  students: ListedStudent[];
  classes: ClassChoice[];
  /** Where one student's page is: this, then their id. */
  base: string;
  /** A class teacher's own list has one class and nobody who has left. */
  single?: boolean;
}

const PAGE = 100;
const FILTERS = [
  { id: "all", label: "Everyone" },
  { id: "none", label: "No log-in yet" },
  { id: "waiting", label: "Haven't logged in" },
  { id: "asked", label: "Haven't agreed" },
  { id: "left", label: "Left the school" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];

const passes = (s: ListedStudent, filter: Filter) =>
  filter === "left" ? s.leftAt !== null : s.leftAt === null && (filter === "all" || (filter === "asked" ? !s.agreed && s.state !== "none" && s.state !== "waiting" : s.state === filter));

/** Everyone on the list. All of it is on the page, so finding one of a thousand is as quick as typing. */
export function Directory({ students, classes, base, single }: Props) {
  const [search, setSearch] = useState("");
  const [classId, setClassId] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);
  const wanted = useDeferredValue(search);
  const searchable = useMemo(() => students.map((s) => ({ s, text: plain(`${s.name} ${s.admissionNo} ${s.username ?? ""}`) })), [students]);
  const found = useMemo(() => {
    const words = plain(wanted).split(/\s+/).filter(Boolean);
    return searchable.filter(({ s, text }) => passes(s, filter) && (!classId || s.classId === classId) && words.every((w) => text.includes(w))).map(({ s }) => s);
  }, [searchable, wanted, classId, filter]);
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setShown(PAGE);
  };
  const filters = FILTERS.filter((f) => f.id !== "left" || (!single && students.some((s) => s.leftAt)));

  return (
    <div className="sl-dir">
      <div className="sl-find" role="search">
        <div className="input-group">
          <MagnifyingGlass size={18} className="icon" aria-hidden />
          <input className="input" type="search" placeholder={single ? "Find a name" : "Find a name or admission number"} aria-label="Find a student" value={search} onChange={(e) => change(setSearch)(e.target.value)} />
        </div>
        {!single && (
          <select className="select" aria-label="Class" value={classId} onChange={(e) => change(setClassId)(e.target.value)}>
            <option value="">All classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <select className="select" aria-label="Show" value={filter} onChange={(e) => change(setFilter)(e.target.value as Filter)}>
          {filters.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
      <p className="sl-count" role="status">
        {found.length === students.filter((s) => !s.leftAt).length && filter === "all" ? `${found.length} ${found.length === 1 ? "student" : "students"}` : `${found.length} found`}
      </p>
      {found.length === 0 ? (
        <p className="sl-none">Nobody matches. Try part of a name, or show everyone.</p>
      ) : (
        <table className="sl-table" data-single={single || undefined}>
          <thead>
            <tr>
              <th scope="col">Name</th>
              {!single && <th scope="col">Class</th>}
              <th scope="col">Admission no.</th>
              <th scope="col">Log-in</th>
              <th scope="col">Shares learning</th>
            </tr>
          </thead>
          <tbody>
            {found.slice(0, shown).map((s) => (
              <tr key={s.id}>
                <th scope="row">
                  <Link href={`${base}/${s.id}`} prefetch={false}>
                    {s.name}
                  </Link>
                </th>
                {!single && <td data-cell="class">{s.leftAt ? "Left" : s.className}</td>}
                <td data-cell="number" className="num">
                  {s.admissionNo || <span className="sl-blank">None</span>}
                </td>
                <td data-cell="login">
                  <span className="sl-state" data-state={s.state}>
                    {LOGIN_WORDS[s.state]}
                  </span>
                </td>
                <td data-cell="agreed">{s.agreed ? "Agreed" : <span className="sl-blank">Not yet</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {found.length > shown && (
        <button type="button" className="btn btn--secondary sl-more" onClick={() => setShown((n) => n + 200)}>
          Show more ({found.length - shown} left)
        </button>
      )}
    </div>
  );
}
