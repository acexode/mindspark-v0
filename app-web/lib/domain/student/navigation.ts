import type { EducationLevel } from "./types";

/**
 * What the sidebar and the phone menu list. The app has more pages than a rail can show at a readable size, so the
 * ones a student opens every day stand alone and the rest sit in a few groups. Nothing here knows about React: an icon
 * is a Phosphor name the shell resolves.
 */
export interface NavItem {
  href: string;
  label: string;
  /** Phosphor icon name, resolved by the sidebar. */
  icon: string;
  /** Marked as the current page only at this very address, not at the pages under it. */
  exact?: boolean;
}

export interface NavGroup {
  id: string;
  label: string;
  icon: string;
  items: NavItem[];
}

export type NavEntry = NavItem | NavGroup;

/** Which pages this student has on top of the ones everyone at their level gets. */
export interface NavOptions {
  utme?: boolean;
  ssce?: boolean;
  /** Cambridge IGCSE: its own exam pages, never the Nigerian ones, and no Challenges, which are all set in Nigeria. */
  igcse?: boolean;
  /** The drafting studio belongs to the AutoCAD course, so only students enrolled in it see it. */
  drafting?: boolean;
}

export function isGroup(entry: NavEntry): entry is NavGroup {
  return "items" in entry;
}

const only = (show: boolean | undefined, item: NavItem): NavItem[] => (show ? [item] : []);

const MISTAKES: NavItem = { href: "/mistakes", label: "Mistakes", icon: "Notebook" };
const CHALLENGES: NavItem = { href: "/challenges", label: "Challenges", icon: "Mountains" };
const CLASSES: NavItem = { href: "/classes", label: "Classes", icon: "ChalkboardTeacher" };
const ARENA: NavItem = { href: "/arena", label: "Arena", icon: "Sword" };
const TUTOR: NavItem = { href: "/tutor", label: "Tutor", icon: "ChatsCircle" };
const BOARD: NavItem = { href: "/board", label: "Board", icon: "Scribble" };
const SKILLS: NavItem = { href: "/skills", label: "Skills", icon: "Toolbox" };
const PLANNER: NavItem = { href: "/planner", label: "Planner", icon: "CalendarCheck" };
const PROGRESS: NavItem = { href: "/progress", label: "Progress", icon: "ChartBar" };
const PROFILE: NavItem = { href: "/profile", label: "Profile", icon: "User" };

function secondaryNav(options: NavOptions): NavEntry[] {
  return [
    { href: "/home", label: "Today", icon: "CalendarBlank" },
    { href: "/library", label: "Library", icon: "Books" },
    TUTOR,
    {
      id: "exams",
      label: "Exams",
      icon: "Certificate",
      items: [
        ...only(options.igcse, { href: "/igcse", label: "IGCSE", icon: "Certificate" }),
        ...only(options.utme && !options.igcse, { href: "/utme", label: "UTME", icon: "Target" }),
        ...only(options.ssce && !options.igcse, { href: "/ssce", label: "WAEC/NECO", icon: "Certificate" }),
      ],
    },
    {
      id: "practise",
      label: "Practise",
      icon: "PencilSimpleLine",
      items: [{ href: "/practice", label: "Practice", icon: "PencilSimpleLine" }, { href: "/quiz", label: "Quiz", icon: "Exam" }, CLASSES, MISTAKES, ...only(!options.igcse, CHALLENGES)],
    },
    ARENA,
    {
      id: "tools",
      label: "Study tools",
      icon: "Toolbox",
      items: [{ href: "/homework", label: "Homework", icon: "Backpack" }, BOARD, SKILLS, { href: "/viva", label: "Interviews", icon: "UsersThree" }],
    },
    { id: "record", label: "My progress", icon: "ChartBar", items: [PLANNER, { href: "/results", label: "Results", icon: "ChartLineUp" }, PROGRESS] },
    PROFILE,
  ];
}

function undergraduateNav(options: NavOptions): NavEntry[] {
  return [
    { href: "/home", label: "Dashboard", icon: "Gauge" },
    { href: "/library", label: "Courses", icon: "GraduationCap" },
    TUTOR,
    {
      id: "practise",
      label: "Practise",
      icon: "PencilSimpleLine",
      items: [{ href: "/practice", label: "Practice", icon: "PencilSimpleLine" }, { href: "/quiz", label: "Assessments", icon: "Exam" }, CLASSES, MISTAKES, CHALLENGES],
    },
    ARENA,
    {
      id: "tools",
      label: "Study tools",
      icon: "Toolbox",
      items: [
        { href: "/study-lab", label: "Study lab", icon: "Flask" },
        { href: "/homework", label: "Assignments", icon: "Backpack" },
        BOARD,
        SKILLS,
        { href: "/viva", label: "Viva", icon: "UsersThree" },
        ...only(options.drafting, { href: "/drafting", label: "Drafting", icon: "PencilRuler" }),
      ],
    },
    { id: "record", label: "My progress", icon: "ChartBar", items: [PLANNER, { href: "/gpa", label: "GPA", icon: "Calculator" }, PROGRESS] },
    PROFILE,
  ];
}

/** The student's navigation. A group with nothing in it is left out (JSS and SS1 have no exam prep yet). */
export function navFor(level: EducationLevel, options: NavOptions = {}): NavEntry[] {
  const entries = level === "undergraduate" ? undergraduateNav(options) : secondaryNav(options);
  return entries.filter((entry) => !isGroup(entry) || entry.items.length > 0);
}

/** Every page in the navigation, groups opened out. */
export function flatNav(entries: NavEntry[]): NavItem[] {
  return entries.flatMap((entry) => (isGroup(entry) ? entry.items : [entry]));
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isCurrentItem(pathname: string, item: NavItem): boolean {
  return item.exact ? pathname === item.href : isActivePath(pathname, item.href);
}

/** The group holding the page the student is on, so the sidebar can open it. */
export function activeGroupId(entries: NavEntry[], pathname: string): string | null {
  return entries.filter(isGroup).find((group) => group.items.some((item) => isCurrentItem(pathname, item)))?.id ?? null;
}
