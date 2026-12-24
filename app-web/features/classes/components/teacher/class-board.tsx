import Link from "next/link";
import { PresentationChart } from "@phosphor-icons/react/dist/ssr";
import { QrCode } from "@/components/ui/qr-code";
import { showClassCode } from "@/lib/domain/classes/code";
import { classLevelName, plural } from "@/lib/domain/classes/labels";
import type { ClassRoom } from "@/lib/domain/classes/types";
import { CopyButton } from "./copy-button";

interface Props {
  room: ClassRoom;
  subjects: string[];
  students: number;
  /** Where the code's QR code leads. */
  link?: string;
}

/** The top of a class page: its name and the code, on the board. */
export function ClassBoard({ room, subjects, students, link }: Props) {
  return (
    <header className="tch-board">
      <div className="tch-board__id">
        <p>
          {classLevelName(room.classLevel)} · {subjects.join(", ")}
        </p>
        <h1>{room.name}</h1>
        <p>{students === 0 ? "No students yet" : plural(students, "student")}</p>
      </div>
      {!room.schoolId && (
        <div className="tch-board__join">
          {link && room.joining && <QrCode text={link} label={`QR code to join ${room.name}`} />}
          <div className="tch-board__code" data-closed={!room.joining || undefined}>
            <span>{room.joining ? "Class code" : "Joining is closed"}</span>
            <b aria-label={`Class code ${room.code.split("").join(" ")}`}>{showClassCode(room.code)}</b>
            <div className="tch-board__tools">
              <Link className="tch-board__tool" href={`/teach/classes/${room.id}/code`}>
                <PresentationChart size={18} aria-hidden /> Show on the board
              </Link>
              <CopyButton text={showClassCode(room.code)} label="Copy" />
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

const TABS = [
  { id: "tests", label: "Tests" },
  { id: "students", label: "Students" },
  { id: "overview", label: "Overview" },
  { id: "topics", label: "Topics" },
  { id: "settings", label: "Settings" },
] as const;
export type ClassTab = (typeof TABS)[number]["id"];
/** A school's class has no settings here: its name, list and end are the school's. */
const tabsOf = (room: Pick<ClassRoom, "schoolId">) => TABS.filter((t) => t.id !== "settings" || !room.schoolId);
export const readTab = (value: string | undefined, room: Pick<ClassRoom, "schoolId">): ClassTab => tabsOf(room).find((t) => t.id === value)?.id ?? "tests";

/** `topics`: only for a class that belongs to a school, whose students agreed to it. */
export function ClassTabs({ room, tab, topics = false }: { room: Pick<ClassRoom, "id" | "schoolId">; tab: ClassTab; topics?: boolean }) {
  return (
    <nav className="tch-tabs" aria-label="This class">
      {tabsOf(room).filter((t) => topics || t.id !== "topics").map((t) => (
        <Link key={t.id} href={t.id === "tests" ? `/teach/classes/${room.id}` : `/teach/classes/${room.id}?tab=${t.id}`} aria-current={t.id === tab ? "page" : undefined} scroll={false}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
