/** "1st", "2nd", "3rd", "11th". */
export function placeWords(place: number): string {
  const tail = place % 100 >= 11 && place % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][place % 10] ?? "th");
  return `${place}${tail}`;
}

/** A moment as a day where the school is: "Mon 14 Dec". */
export const dayIn = (timeZone: string) => (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone }).format(new Date(iso));
