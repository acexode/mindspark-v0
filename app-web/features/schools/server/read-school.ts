import { getCountries, openCountries } from "@/lib/content/countries";
import { tidy } from "@/lib/domain/classes/words";
import { readSchoolDetails, roleProblem, schoolDetailErrors } from "@/lib/domain/schools/form";

/** Reading the forms a school and its first administrator are made from. */
export const str = (value: unknown) => (typeof value === "string" ? value.slice(0, 400) : "");
const FIELDS = ["school", "country", "region", "town", "phone", "role", "name", "identifier"] as const;
export const typed = (form: FormData) => Object.fromEntries(FIELDS.map((f) => [f, str(form.get(f))]));

/** The school's half of either form, checked. Only a country that is open can be chosen. */
export function readSchool(form: FormData) {
  const country = openCountries().find((c) => c.code === str(form.get("country"))) ?? (openCountries().length === 1 ? openCountries()[0] : undefined);
  const details = readSchoolDetails({ name: form.get("school"), region: form.get("region"), town: form.get("town"), phone: form.get("phone") });
  const role = tidy(form.get("role"));
  const { name, ...rest } = schoolDetailErrors(details, country ?? getCountries()[0]!);
  const errors: Record<string, string> = { ...rest };
  if (name) errors.school = name;
  if (!country) errors.country = "Choose the country.";
  const job = roleProblem(role);
  if (job) errors.role = job;
  return { country: country?.code ?? "", details, role, errors };
}

/** The person's half. */
export const readAdult = (form: FormData) => ({ name: str(form.get("name")), identifier: str(form.get("identifier")), password: str(form.get("password")), terms: form.get("terms") === "on" });
