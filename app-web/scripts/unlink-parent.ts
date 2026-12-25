/**
 * Ends a link between an adult and a student, for when a family asks us to: a secondary student can't do it alone
 * (docs/schools-design.md §1, decision 7). Check who is asking first. Needs the database; on PGlite, stop the app first.
 *
 *   npm run parents -- amaka.obi                          # who is linked to this student
 *   npm run parents -- amaka.obi --remove ada@example.com # takes that adult off; the student is told
 */
import { eq } from "drizzle-orm";
import { guardiansOf, unlinkGuardian } from "../lib/server/adults/guardians";
import { closeDb, getDb, inTransaction } from "../lib/server/db/client";
import { storeMode } from "../lib/server/db/config";
import { authUsers } from "../lib/server/db/schema";
import { record } from "../lib/server/schools/log";

const [who = "", flag, email = ""] = process.argv.slice(2);

async function main(): Promise<string> {
  if (storeMode() !== "db") return "Parents need the database. Run this with MINDSPARK_STORE=db.";
  const db = await getDb();
  const by = who.includes("@") ? authUsers.email : authUsers.username;
  const [student] = who ? await db.select().from(authUsers).where(eq(by, who.trim().toLowerCase())) : [];
  if (!student) return "Say whose account: npm run parents -- <username or email> [--remove <the adult's email>]";
  const links = await guardiansOf(student.profileId);
  const adults = await Promise.all(links.map(async (g) => ({ ...g, user: (await db.select().from(authUsers).where(eq(authUsers.profileId, g.adultId)))[0] })));
  if (flag !== "--remove") {
    return adults.length === 0 ? "Nobody is linked." : adults.map((a) => `${a.user?.name ?? "No account"}, ${a.user?.email ?? a.adultId}, since ${a.linkedAt.slice(0, 10)}`).join("\n");
  }
  const adult = adults.find((a) => a.user?.email === email.trim().toLowerCase());
  if (!adult?.user) return "No adult with that email is linked to them.";
  const { name } = adult.user;
  await inTransaction(async () => {
    await unlinkGuardian(adult.adultId, student.profileId);
    await record({ action: "guardian-removed", said: `${name} is no longer linked to you, and can't see your progress any more.`, actor: { id: "mindspark", name: "Mindspark" }, aboutId: student.profileId });
  });
  return `${name} is no longer linked.`;
}

main()
  .then((said) => console.log(said))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void closeDb());
