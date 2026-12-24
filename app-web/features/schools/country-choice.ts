import type { CountryChoice } from "@/features/schools/components/school-fields";
import type { Country } from "@/lib/content/country-schema";

/** Only what a form shows goes to the browser. */
export const countryChoice = (c: Country): CountryChoice => ({ code: c.code, name: c.name, regionLabel: c.region.label, regions: c.region.names, phoneExample: c.dialling.example });
