import { notFound } from "next/navigation";
import { isSchoolServer } from "@/lib/server/hub/access";

export const dynamic = "force-dynamic";

/** A school's own computer. Anywhere else there is no such place. Each page asks again who may see it. */
export default function ServerLayout({ children }: { children: React.ReactNode }) {
  if (!isSchoolServer()) notFound();
  return children;
}
