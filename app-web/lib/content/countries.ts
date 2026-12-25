import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { countrySchema, type Country } from "./country-schema";

const DIR = path.join(process.cwd(), "content", "countries");

/** Where everyone who joined before there was a choice is, and what a missing country means. */
export const HOME_COUNTRY = "NG";

let cached: Country[] | null = null;

/** Every country, in the order they are offered. Throws when a file is wrong: a school must not run on a broken one. */
export function getCountries(): Country[] {
  if (cached && process.env.NODE_ENV === "production") return cached;
  cached = readdirSync(DIR)
    .filter((file) => file.endsWith(".json"))
    .map((file) => countrySchema.parse(JSON.parse(readFileSync(path.join(DIR, file), "utf-8"))))
    .sort((a, b) => a.order - b.order);
  return cached;
}

/** The ones a person or a school can choose. */
export const openCountries = () => getCountries().filter((c) => c.open);

export function getCountry(code: string | undefined): Country {
  const countries = getCountries();
  const found = countries.find((c) => c.code === (code ?? HOME_COUNTRY));
  if (!found) throw new Error(`No country file for "${code}".`);
  return found;
}
