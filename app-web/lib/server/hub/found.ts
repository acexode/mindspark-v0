import "server-only";
import type { SchoolDetails } from "@/lib/domain/schools/form";
import { foundSchool } from "@/lib/server/schools/found";
import { record } from "@/lib/server/schools/log";
import { allOrNothing, Refused, type Outcome } from "@/lib/server/schools/outcome";
import { decideSchool, schoolsByStatus } from "@/lib/server/schools/repo";

/**
 * The school a server is for, with its first administrator. It is open at once: we phone a school that signs up on our own
 * site because anybody could have typed its name, but here the person typing has the school's computer in front of them.
 */
export function foundHere(adult: { id: string; name: string }, details: SchoolDetails, country: string, role: string): Promise<Outcome<{ schoolId: string }>> {
  return allOrNothing(async () => {
    if ((await schoolsByStatus()).length > 0) throw new Refused("This server has its school already. Log in instead.");
    const made = await foundSchool(adult, details, country, role);
    if (!made.ok) throw new Refused(made.message);
    await decideSchool(made.schoolId, "approved", adult.id);
    await record({ action: "school-decided", said: "Set the school up on its own server", actor: adult, schoolId: made.schoolId });
    return { schoolId: made.schoolId };
  });
}
