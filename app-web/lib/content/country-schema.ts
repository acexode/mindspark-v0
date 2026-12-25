import { z } from "zod";
import { classesFor } from "@/lib/domain/student/types";

/**
 * A country as data (`content/countries/<name>.json`): everything about schools and parents that differs from one
 * country to the next. School and parent code asks the country; it never writes a class name, a state, a currency or a
 * time zone itself (docs/schools-design.md §12, held by tests/guards/countries.test.ts).
 */
export const countrySchema = z
  .object({
    /** ISO 3166-1 alpha-2. */
    code: z.string().regex(/^[A-Z]{2}$/),
    name: z.string().min(2),
    demonym: z.string().min(2),
    /** Can be chosen at sign-up. Only true when there are lessons for the classes below. */
    open: z.boolean(),
    order: z.number().int().positive(),
    dialling: z.object({
      code: z.string().regex(/^\+\d{1,4}$/),
      example: z.string().min(4),
      /** How many digits a national number may have, fewest and most. */
      digits: z.tuple([z.number().int(), z.number().int()]),
    }),
    timeZone: z.string().refine((zone) => {
      try {
        return Boolean(new Intl.DateTimeFormat("en", { timeZone: zone }));
      } catch {
        return false;
      }
    }, "not a time zone"),
    currency: z.object({ code: z.string().regex(/^[A-Z]{3}$/), symbol: z.string().min(1) }),
    region: z.object({ label: z.string().min(2), names: z.array(z.string().min(2)).min(1) }),
    terms: z.array(z.string().min(2)).min(1).max(4),
    /** What a school year is called: "Session", "School year". */
    yearLabel: z.string().min(2),
    /** Youngest first. `id` is the class level lessons and questions are filtered by; `name` is what people read. */
    classes: z.array(z.object({ id: z.string(), name: z.string().min(1), level: z.literal("secondary") })).min(1),
    /** Subjects schools there teach that Mindspark has no lessons for: suggestions, so a report can be complete. */
    otherSubjects: z.array(z.string().min(2)),
  })
  .superRefine((country, ctx) => {
    const known = classesFor("secondary") as readonly string[];
    for (const c of country.classes) if (!known.includes(c.id)) ctx.addIssue({ code: "custom", message: `${c.id} is not a class level Mindspark knows` });
    if (new Set(country.classes.map((c) => c.id)).size !== country.classes.length) ctx.addIssue({ code: "custom", message: "a class is listed twice" });
    if (new Set(country.region.names).size !== country.region.names.length) ctx.addIssue({ code: "custom", message: "a region is listed twice" });
    if (country.dialling.digits[0] > country.dialling.digits[1]) ctx.addIssue({ code: "custom", message: "dialling digits run backwards" });
  });

export type Country = z.infer<typeof countrySchema>;
