import { z } from "zod";
import { classesFor } from "@/lib/domain/student/types";

/**
 * A country as data (`content/countries/<name>.json`): everything about schools and parents that differs from one
 * country to the next. School and parent code asks the country; it never writes a class name, a state, a currency or a
 * time zone itself (docs/schools-design.md §12, held by tests/guards/countries.test.ts).
 */
const partSchema = z.object({ name: z.string().min(1), max: z.number().int().positive() });
const bandSchema = z.object({ grade: z.string().min(1).max(4), min: z.number().int().min(0).max(100), remark: z.string().min(2) });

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
    /** How schools there usually mark, offered as a start: the school changes anything it likes. Schools differ, so none is "the" way. */
    results: z.object({
      schemes: z.array(z.object({ name: z.string().min(2), levels: z.array(z.string()).min(1), parts: z.array(partSchema), bands: z.array(bandSchema) })).min(1),
      /** What class teachers usually rate, out of 5. */
      ratings: z.array(z.string().min(2)),
    }),
    /** Subjects schools there teach that Mindspark has no lessons for: suggestions, so a report can be complete. */
    otherSubjects: z.array(z.string().min(2)),
  })
  .superRefine((country, ctx) => {
    const known = classesFor("secondary") as readonly string[];
    for (const c of country.classes) if (!known.includes(c.id)) ctx.addIssue({ code: "custom", message: `${c.id} is not a class level Mindspark knows` });
    if (new Set(country.classes.map((c) => c.id)).size !== country.classes.length) ctx.addIssue({ code: "custom", message: "a class is listed twice" });
    const marked = country.results.schemes.flatMap((s) => s.levels);
    if ([...marked].sort().join() !== country.classes.map((c) => c.id).sort().join()) ctx.addIssue({ code: "custom", message: "every class needs exactly one way of marking" });
    for (const s of country.results.schemes) {
      if (s.parts.reduce((n, p) => n + p.max, 0) !== 100) ctx.addIssue({ code: "custom", message: `the parts of ${s.name} don't add up to 100` });
      if (s.bands.at(-1)?.min !== 0 || s.bands.some((b, i) => i > 0 && b.min >= s.bands[i - 1]!.min)) ctx.addIssue({ code: "custom", message: `the grades of ${s.name} must run from high to low and end at 0` });
    }
    if (new Set(country.region.names).size !== country.region.names.length) ctx.addIssue({ code: "custom", message: "a region is listed twice" });
    if (country.dialling.digits[0] > country.dialling.digits[1]) ctx.addIssue({ code: "custom", message: "dialling digits run backwards" });
  });

export type Country = z.infer<typeof countrySchema>;
