/** A short notice from the school. One way: nobody can reply (docs/schools-design.md §6.3). */
export interface NoticeAudience {
  who: "students-and-parents" | "students" | "parents" | "staff";
  /** Only these classes; empty for the whole school. Always empty for staff. */
  classIds: string[];
}

export interface Notice {
  id: string;
  schoolId: string;
  title: string;
  body: string;
  audience: NoticeAudience;
  /** The name signed under it, kept as it was. */
  byName: string;
  createdAt: string;
  /** Taken back: nobody but administrators sees it any more. */
  withdrawnAt: string | null;
}
