import { localDate } from "@/lib/domain/student/activity";

/** The local (Nigerian) date of an event's ISO time. */
export const dayOf = (iso: string): string => localDate(new Date(iso));
