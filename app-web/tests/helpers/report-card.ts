import type { CardSubject, GradeBand, Mark, ReportCard, ResultPart } from "@/lib/domain/school-results/types";

/** Made-up report cards for tests and for looking at the pages: a class whose figures agree with each other. */
export const BANDS: GradeBand[] = [["A1", 75, "Excellent"], ["B2", 70, "Very good"], ["B3", 65, "Good"], ["C4", 60, "Credit"], ["C5", 55, "Credit"], ["C6", 50, "Credit"], ["D7", 45, "Pass"], ["E8", 40, "Pass"], ["F9", 0, "Fail"]].map(([grade, min, remark]) => ({ grade: String(grade), min: Number(min), remark: String(remark) }));
export const THREE_PARTS: ResultPart[] = [{ key: "t1", name: "1st test", max: 20 }, { key: "t2", name: "2nd test", max: 20 }, { key: "exam", name: "Exam", max: 60 }];
export const FIVE_PARTS: ResultPart[] = [{ key: "a", name: "Assignment", max: 10 }, { key: "p", name: "Project", max: 10 }, { key: "t1", name: "1st test", max: 10 }, { key: "t2", name: "2nd test", max: 10 }, { key: "exam", name: "Exam", max: 60 }];
export const SUBJECT_LIST: Array<Pick<CardSubject, "key" | "name" | "subjectId">> = [
  { key: "maths", name: "Mathematics", subjectId: "sec.mathematics" },
  { key: "english", name: "English Language", subjectId: "sec.english" },
  { key: "physics", name: "Physics", subjectId: "sec.physics" },
  { key: "chemistry", name: "Chemistry", subjectId: "sec.chemistry" },
  { key: "biology", name: "Biology", subjectId: "sec.biology" },
  { key: "economics", name: "Economics", subjectId: "sec.economics" },
  ...["Further Mathematics", "Geography", "Civic Education", "Christian Religious Studies", "Agricultural Science", "Yoruba", "Computer Studies", "Technical Drawing", "Physical and Health Education"].map((name) => ({ key: name.toLowerCase().replace(/\W+/g, "-"), name })),
];
const RATINGS = ["Punctuality", "Neatness", "Politeness", "Honesty", "Attentiveness", "Relationship with others"];
const SKILLS = ["Handwriting", "Reading", "Verbal fluency", "Sports and games", "Drawing and painting", "Handling of tools", "Music"];
const BEHAVIOUR = [...RATINGS, "Attendance at class", "Self-control", "Sense of responsibility", "Obedience", "Initiative", "Perseverance", "Organisational ability"];
const LETTERHEAD = { motto: "Knowledge, character and service", address: "14 Emir's Palace Road, Sabon Gari", phone: "0803 123 4567", email: "office@unitycollege.example" };
const TEACHER = "Works steadily and asks good questions. More practice with Mathematics every evening would lift the whole result.";
const HEAD = "A pleasing term. Keep it up.";

export interface ClassOptions {
  subjects?: number;
  parts?: ResultPart[];
  positions?: boolean;
  comparisons?: boolean;
  /** 0, 1 or 2. The last has the terms before it. */
  term?: number;
  /** Everything a school can add: a fuller letterhead, twenty ratings under two headings, earlier terms, one grade for it all. */
  everything?: boolean;
  school?: ReportCard["school"];
  className?: string;
  level?: string;
  /** Replaces a total worked out from the marks, for one student and subject. */
  marks?: Record<string, Record<string, Record<string, Mark>>>;
  change?: (card: ReportCard, i: number) => ReportCard;
}

const TERMS = ["First term", "Second term", "Third term"];
const one = (n: number) => Math.round(n * 10) / 10;
/** The same every time for the same student, subject and part. */
const noise = (...n: number[]) => (Math.abs(Math.sin(n.reduce((a, b, i) => a + (b + 1) * [12.9898, 78.233, 37.719][i]!, 0)) * 43758.5453) % 1 + 1) % 1;

export function classCards(names: readonly string[], options: ClassOptions = {}): ReportCard[] {
  const { everything = false } = options;
  const { parts = THREE_PARTS, positions = false, comparisons = false, term = 0, marks: fixed = {} } = options;
  const subjects = SUBJECT_LIST.slice(0, options.subjects ?? SUBJECT_LIST.length);
  const table = names.map((name, i) =>
    subjects.map((s, j) => {
      const level = 0.34 + 0.5 * noise(i, 3) + 0.22 * (noise(i, j) - 0.5);
      const marks: Record<string, Mark> = fixed[name]?.[s.key] ?? Object.fromEntries(parts.map((p, k) => [p.key, Math.max(1, Math.min(p.max, Math.round(p.max * (level + 0.2 * (noise(i, j, k) - 0.5)))))]));
      return { marks, total: Object.values(marks).reduce<number>((n, m) => n + (typeof m === "number" ? m : 0), 0) };
    }),
  );
  const rank = (all: readonly number[], mine: number) => 1 + all.filter((x) => x > mine).length;
  const averages = table.map((row) => one(row.reduce((n, c) => n + c.total, 0) / row.length));
  return names.map((name, i) => {
    const row = table[i]!;
    const list = subjects.map((s, j): CardSubject => {
      const totals = table.map((r) => r[j]!.total);
      const { marks, total } = row[j]!;
      const band = BANDS.find((b) => total >= b.min)!;
      const terms = term === 2 ? [Math.max(20, total - 6), Math.min(98, total + 3), total] : term === 1 && everything ? [Math.max(20, total - 6), total] : undefined;
      return {
        ...s, marks, total, grade: band.grade, remark: band.remark,
        ...(positions ? { position: rank(totals, total) } : {}),
        ...(comparisons ? { classAverage: one(totals.reduce((a, b) => a + b, 0) / totals.length), highest: Math.max(...totals), lowest: Math.min(...totals) } : {}),
        ...(terms ? { terms, yearAverage: one(terms.reduce((a, b) => a + b, 0) / terms.length) } : {}),
      };
    });
    const card: ReportCard = {
      v: 1,
      school: { ...(options.school ?? { name: "Unity College, Kano", town: "Kano", region: "Kano" }), ...(everything ? LETTERHEAD : {}) },
      student: { name, admissionNo: `UC/24/${101 + i}` },
      className: options.className ?? "SS2 Gold",
      level: options.level ?? "SS2",
      year: "2026/2027",
      term,
      termName: TERMS[term]!,
      parts,
      bands: BANDS,
      subjects: list,
      total: list.reduce((n, s) => n + s.total, 0),
      outOf: list.length * 100,
      average: averages[i]!,
      classSize: names.length,
      ...(positions ? { position: rank(averages, averages[i]!) } : {}),
      ...(comparisons ? { classAverage: one(averages.reduce((a, b) => a + b, 0) / averages.length) } : {}),
      ...(comparisons && everything ? { classHighest: Math.max(...averages), classLowest: Math.min(...averages) } : {}),
      ...(term === 2 || (term === 1 && everything) ? { yearAverage: one(list.reduce((n, s) => n + s.yearAverage!, 0) / list.length) } : {}),
      ...(term === 1 && everything ? { yearSoFar: true as const } : {}),
      ...(everything ? { overall: (({ grade, remark }) => ({ grade, remark }))(BANDS.find((b) => averages[i]! >= b.min)!), termEnded: "2026-12-18" } : {}),
      ratings: (everything ? [...BEHAVIOUR.map((name) => ({ name, group: "Behaviour" })), ...SKILLS.map((name) => ({ name, group: "Skills" }))] : RATINGS.map((name) => ({ name }))).map((r, k) => ({ ...r, value: 3 + Math.floor(noise(i, k) * 3) })),
      attendance: { opened: 62, present: 62 - (i % 7), late: i % 4, absent: i % 7 },
      teacherComment: { text: TEACHER, by: "Ruth Eze" },
      headComment: { text: HEAD, by: "Grace Adeyemi" },
      nextTermStarts: "2027-01-11",
      publishedAt: "2026-12-18T09:00:00.000Z",
      corrections: [],
    };
    return options.change ? options.change(card, i) : card;
  });
}
export const oneCard = (options: ClassOptions = {}, name = "Ada Obi"): ReportCard => classCards([name, "Musa Bello", "Tobi Eze"], options)[0]!;

export const NAMES = ["Bello Amina", "Okafor Chidi", "Adeyemi Tobi", "Oghene Efe", "Musa Zainab", "Eze Ngozi", "Danladi Musa", "Obi Ifeoma", "Lawal Sadiq", "Akande Bisi", "Okoro Emeka", "Yusuf Halima", "Balogun Kunle", "Obi Ada", "Garba Yusuf", "Ojo Funke", "Nnamdi Uche", "Sule Aisha", "Alabi Segun", "Ude Nkechi", "Ibrahim Farouk", "Bassey Temi"];
export const manyNames = (n: number): string[] => Array.from({ length: n }, (_, i) => `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` ${["Blessing", "Oluwaseun", "Chukwuemeka"][Math.floor(i / NAMES.length) - 1] ?? "Hope"}` : ""}`);

/** A made-up school's crest. */
export const CREST = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGQAAAB0CAMAAABE6mf9AAAASFBMVEUDBwYlRjnuvUXa4N0KMCE6WEyZqaNSbWL6xEcXPC0AVVUXOy14jYUHcAhthHtfZjWdjDy9x8O2wb24nECFfjoAAFUXOy37/Pyy82lbAAAAGHRSTlMC/v//9v////+oA17/BP////////8D/v/E/EUBAAAD4ElEQVR42u2a7bKiMAyGSRs+BATU3XL/d7pJCghYgUJxdt2TH2fOONKH5E3bl2IUfUdc+Y85OaLvg8BJMYaAbs+JeAxpvwkSBxdEv0IgeFv9QH4gP5BTIQAnQ6BuFMXjF5wGgUZlfTRwDqRWmRoiU/UZkDobMRjThIfUUwRT6tAQUC+QVYo3pHllqOwRFgLKFSup+ELqzAlpgkIaN0QFhag3EAgIATdE/XsQ8xHI4xPC//pEC0P2gcnoXlZU8AVSnb9Aupb6JvymNS/YGZvWbGvM1hn7jET9YAuhxE1s2OL3WiLriJRqNiCOmLv+wfnHC38jBPeOi5shoJMU/EFoIE10vBXCBxZ+IAHc+oOOzRDm3Mt0S+nQxGWiR6cpPhCbUBUvcQiQJnp2ZOMLWaqcFcFxLrQH4gI9RQgImUg0ESEspJMIHDUKC6FIzepZ3XFIbPT/BuEzSDgd0n4agjazODQkpo4nCMrbjQuIRmloSEoQGuxCiFwgt3MgN4HklAtBMGnbEsNCsGzbBBnCUUD/QViIvXEo7BunoX5hy9XpHEm5omcnhIRM3ge8tlcYyKi5elEmyru3ow0Q2trmuhf9m0DLva9srCuQ+d557yXpws55DcsWYQHisBvdgDhAqF4mGU/HEaiag+YQnZQuP2NL082SUb0SXLRtLshbC8gip8jV+m0ReddfGhYN6Byy6DFttYbeYkjRoc0GFyeQNc/XF6YYv2lGOx/X/WiVxMYtguuxASevs7upkm57Nli3x+lskthZjzLRdcDnH1IEB0UmqlQYAoFVr0geTSgrDeYV3FrDdjUJA7aShzHQqxvNIfl27ber/pKIFAxCFGyYh86wBbsfhcjyC8aJ4A4DuwvAQUFKGsFRrOlqvJ8CyIKYt8WKrDs6RBHGbZmRH6SM8rgu/SanNxW7Zj4O5mElOkq5g8Jds4kx6JL4Q5JVzV8od09Z4O7BsA6c1lHtIwymWtbwrQw7K/mixKtUOl2ag+4Vxl63cUm0dwTTPX016KZsMjFfuyQFuQObBu+EPpFH1wtdA3Q1YRalwVi+RF82l6tHrcbJ3OwIbxFyHzvSeHYZ16ISlxW7GTE7MV3xufdlF4IyLzgZEEtHzwQ4N0epZMF5AhaRf6l6DCfTYfTY0vGJlx4Q5rIXYSk0MxkjI7a3SswvDVuJBdclI6RSuxndToaMMal19uSByarKvzeuIEilAoRg+CFPzx/cgiHyJ6arkq2b/EymOF6pFwxy03JDY8AsphhZXwiGsppgcQ2VxUSbS7+MUdMW0RmRD4uAzIszspBRqT7XAkWK6zmIqBs673B/W/wBTQq17q58uGkAAAAASUVORK5CYII=";
